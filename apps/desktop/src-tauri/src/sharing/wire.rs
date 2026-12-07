// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! Single sender per connection. Both peers contribute a fresh 256-bit challenge.
//! The invitation contains a random 256-bit secret, never a user-chosen password.
use std::io::{self, Read, Write};
use std::net::TcpStream;
use std::time::Duration;

use anyhow::{Result, ensure};
use base64::{Engine as _, prelude::BASE64_URL_SAFE_NO_PAD as B64};
use ring::{
    aead, hmac,
    rand::{SecureRandom, SystemRandom},
};

const MAGIC: &[u8] = b"Starfolio/1";
const MAX: usize = 32 << 20;

fn random() -> Result<[u8; 32]> {
    let mut bytes = [0; 32];
    SystemRandom::new()
        .fill(&mut bytes)
        .map_err(|_| io::Error::other("random"))?;
    Ok(bytes)
}

pub fn invite() -> Result<String> {
    Ok(B64.encode(random()?))
}

pub fn decode(secret: &str) -> Result<[u8; 32]> {
    B64.decode(secret)?
        .try_into()
        .map_err(|_| anyhow::anyhow!("invalid invitation"))
}

pub struct Channel {
    io: TcpStream,
    key: aead::LessSafeKey,
    sequence: u64,
    receipt: hmac::Key,
}

impl Channel {
    pub fn open(mut io: TcpStream, secret: &str, server: bool) -> Result<Self> {
        // Winsock can inherit the listener's nonblocking mode on accept.
        // Only accept is polled. Handshake and frame I/O rely on timeouts.
        io.set_nonblocking(false)?;
        io.set_nodelay(true)?;
        io.set_read_timeout(Some(Duration::from_secs(4)))?;
        io.set_write_timeout(Some(Duration::from_secs(8)))?;
        let auth = hmac::Key::new(hmac::HMAC_SHA256, &decode(secret)?);
        let mut hello = [0; 64];
        let (host, peer) = hello.split_at_mut(32);
        if server {
            host.copy_from_slice(&random()?);
            io.write_all(host)?;
            io.read_exact(peer)?;
        } else {
            io.read_exact(host)?;
            peer.copy_from_slice(&random()?);
            io.write_all(peer)?;
        }
        let transcript = |role: u8| [MAGIC, &[role], &hello].concat();
        let mut proof = [0; 32];
        if server {
            io.read_exact(&mut proof)?;
            hmac::verify(&auth, &transcript(1), &proof)
                .map_err(|_| io::Error::from(io::ErrorKind::PermissionDenied))?;
            io.write_all(hmac::sign(&auth, &transcript(2)).as_ref())?;
        } else {
            io.write_all(hmac::sign(&auth, &transcript(1)).as_ref())?;
            io.read_exact(&mut proof)?;
            hmac::verify(&auth, &transcript(2), &proof)
                .map_err(|_| io::Error::from(io::ErrorKind::PermissionDenied))?;
        }
        let material = hmac::sign(&auth, &transcript(3));
        let key = aead::UnboundKey::new(&aead::CHACHA20_POLY1305, material.as_ref())
            .map_err(|_| io::Error::other("key"))?;
        io.set_read_timeout(Some(Duration::from_secs(14)))?;
        Ok(Self {
            io,
            key: aead::LessSafeKey::new(key),
            sequence: 0,
            receipt: hmac::Key::new(
                hmac::HMAC_SHA256,
                hmac::sign(&auth, &transcript(4)).as_ref(),
            ),
        })
    }

    fn nonce(&mut self) -> Result<aead::Nonce> {
        self.sequence = self
            .sequence
            .checked_add(1)
            .ok_or_else(|| io::Error::other("sequence"))?;
        let mut nonce = [0; 12];
        nonce[4..].copy_from_slice(&self.sequence.to_be_bytes());
        Ok(aead::Nonce::assume_unique_for_key(nonce))
    }

    pub fn send(&mut self, mut bytes: Vec<u8>) -> Result<()> {
        ensure!(bytes.len() <= MAX - 16);
        let size = u32::try_from(bytes.len() + 16)?.to_be_bytes();
        let nonce = self.nonce()?;
        self.key
            .seal_in_place_append_tag(nonce, aead::Aad::from(size), &mut bytes)
            .map_err(|_| io::Error::other("seal"))?;
        self.io.write_all(&size)?;
        self.io.write_all(&bytes)?;
        // A silent or suspended receiver must not keep the only slot forever.
        let mut tag = [0; 32];
        self.io.read_exact(&mut tag)?;
        hmac::verify(&self.receipt, &self.sequence.to_be_bytes(), &tag)
            .map_err(|_| io::Error::other("invalid receipt"))?;
        Ok(())
    }

    pub fn receive(&mut self) -> Result<Vec<u8>> {
        let mut size = [0; 4];
        self.io.read_exact(&mut size)?;
        let len = u32::from_be_bytes(size) as usize;
        ensure!((16..=MAX).contains(&len));
        let mut bytes = vec![0; len];
        self.io.read_exact(&mut bytes)?;
        let nonce = self.nonce()?;
        let n = self
            .key
            .open_in_place(nonce, aead::Aad::from(size), &mut bytes)
            .map_err(|_| io::Error::other("invalid frame"))?
            .len();
        self.io
            .write_all(hmac::sign(&self.receipt, &self.sequence.to_be_bytes()).as_ref())?;
        bytes.truncate(n);
        Ok(bytes)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn nonblocking_accepted_stream_waits_for_peer() -> Result<()> {
        let listener = TcpListener::bind("127.0.0.1:0")?;
        let client = TcpStream::connect(listener.local_addr()?)?;
        let (server, _) = listener.accept()?;
        // Reproduce Winsock inheritance even on systems with blocking accept results.
        server.set_nonblocking(true)?;
        let secret = invite()?;
        let key = secret.clone();
        let sender = std::thread::spawn(move || -> Result<()> {
            Channel::open(server, &key, true)?.send(vec![42])
        });
        client.set_read_timeout(Some(Duration::from_secs(4)))?;
        assert_eq!(client.peek(&mut [0; 1])?, 1);
        std::thread::sleep(Duration::from_millis(50));
        let mut channel = Channel::open(client, &secret, false)?;
        assert_eq!(channel.receive()?, vec![42]);
        sender.join().expect("sender ran")
    }

    #[test]
    fn authenticated_loopback() -> Result<()> {
        for matched in [true, false] {
            let listener = TcpListener::bind("127.0.0.1:0")?;
            let address = listener.local_addr()?;
            let key = invite()?;
            let client = if matched { key.clone() } else { invite()? };
            let sender = std::thread::spawn(move || -> Result<()> {
                let mut ch = Channel::open(listener.accept()?.0, &key, true)?;
                ch.send(vec![7; 4096])?;
                ch.send(vec![])
            });
            let channel = Channel::open(TcpStream::connect(address)?, &client, false);
            if matched {
                let mut ch = channel?;
                assert_eq!(ch.receive()?, vec![7; 4096]);
                assert!(ch.receive()?.is_empty());
            } else {
                assert!(channel.is_err());
            }
            assert_eq!(sender.join().expect("sender ran").is_ok(), matched);
        }
        Ok(())
    }
}
