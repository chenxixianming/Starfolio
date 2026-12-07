// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

use std::net::SocketAddrV4;

pub fn lan(input: &str) -> Option<SocketAddrV4> {
    let address = input.parse::<SocketAddrV4>().ok()?;
    let ip = address.ip();
    (address.port() >= 1024 && (ip.is_private() || ip.is_loopback() || ip.is_link_local()))
        .then_some(address)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn never_listen_on_all_interfaces_or_connect_to_public_addresses() {
        for address in [
            "0.0.0.0:24880",
            "1.1.1.1:4433",
            "example.org:24880",
            "10.0.0.2:22",
            "::",
        ] {
            assert!(lan(address).is_none());
        }
        for address in [
            "192.168.1.1:24880",
            "172.16.0.2:8080",
            "10.1.2.3:1024",
            "127.0.0.1:1234",
        ] {
            assert!(lan(address).is_some());
        }
    }
}
