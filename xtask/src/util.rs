// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

use std::env;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::process::Command;

use anyhow::{Context, Result, bail};

/// The release signing key's variables. Only `tauri signer sign` may see
/// them: builds run scripts from hundreds of packages.
const KEY_VARS: [&str; 3] = [
    "TAURI_SIGNING_PRIVATE_KEY",
    "TAURI_SIGNING_PRIVATE_KEY_PATH",
    "TAURI_SIGNING_PRIVATE_KEY_PASSWORD",
];

/// Takes the signing key's variables out of a child's environment.
pub fn without_key(cmd: &mut Command) -> &mut Command {
    for var in KEY_VARS {
        cmd.env_remove(var);
    }
    cmd
}

/// The repository root: the parent of this crate's manifest directory.
pub fn repo_root() -> PathBuf {
    let manifest = Path::new(env!("CARGO_MANIFEST_DIR"));
    manifest.parent().unwrap_or(manifest).to_path_buf()
}

/// A command that runs in the repository root.
///
/// Every child gets `RUSTUP_AUTO_INSTALL=0`, and `RUSTUP_TOOLCHAIN=stable`
/// unless the caller already chose a toolchain (CI pins an exact version).
/// This keeps a dependency's `rust-toolchain.toml` from installing nightly.
pub fn command(program: impl AsRef<OsStr>, root: &Path) -> Command {
    let mut cmd = Command::new(program);
    cmd.current_dir(root).env("RUSTUP_AUTO_INSTALL", "0");
    if env::var_os("RUSTUP_TOOLCHAIN").is_none() {
        cmd.env("RUSTUP_TOOLCHAIN", "stable");
    }
    cmd
}

/// The cargo that is running this xtask, falling back to the one on PATH.
pub fn cargo(root: &Path) -> Command {
    command(env::var_os("CARGO").unwrap_or_else(|| "cargo".into()), root)
}

/// A Node tool such as `pnpm`. On Windows these are often `.cmd` shims, which
/// `Command::new` does not find without the extension.
pub fn node_tool(name: &str, root: &Path) -> Command {
    if cfg!(windows) {
        for ext in ["exe", "cmd"] {
            let file = format!("{name}.{ext}");
            if find_on_path(&file).is_some() {
                return command(file, root);
            }
        }
    }
    command(name, root)
}

fn find_on_path(file: &str) -> Option<PathBuf> {
    let paths = env::var_os("PATH")?;
    env::split_paths(&paths)
        .map(|dir| dir.join(file))
        .find(|candidate| candidate.is_file())
}

/// Runs a command with inherited output and fails on a non-zero exit.
pub fn run(cmd: &mut Command) -> Result<()> {
    println!("$ {}", describe(cmd));
    let status = cmd
        .status()
        .with_context(|| format!("failed to start `{}`", describe(cmd)))?;
    if !status.success() {
        bail!("`{}` failed ({status})", describe(cmd));
    }
    Ok(())
}

/// Runs a command and returns its stdout. Fails on a non-zero exit.
pub fn output(cmd: &mut Command) -> Result<String> {
    let out = cmd
        .output()
        .with_context(|| format!("failed to start `{}`", describe(cmd)))?;
    if !out.status.success() {
        bail!(
            "`{}` failed ({}): {}",
            describe(cmd),
            out.status,
            String::from_utf8_lossy(&out.stderr).trim()
        );
    }
    String::from_utf8(out.stdout).with_context(|| format!("`{}` printed non-UTF-8", describe(cmd)))
}

/// Runs a command and returns its raw stdout. Fails on a non-zero exit.
pub fn output_bytes(cmd: &mut Command) -> Result<Vec<u8>> {
    let out = cmd
        .output()
        .with_context(|| format!("failed to start `{}`", describe(cmd)))?;
    if !out.status.success() {
        bail!("`{}` failed ({})", describe(cmd), out.status);
    }
    Ok(out.stdout)
}

fn describe(cmd: &Command) -> String {
    let mut parts = vec![cmd.get_program().to_string_lossy().into_owned()];
    parts.extend(cmd.get_args().map(|a| a.to_string_lossy().into_owned()));
    parts.join(" ")
}

/// Chinese, Japanese and Korean characters, including full-width punctuation.
pub fn is_cjk(c: char) -> bool {
    matches!(
        c as u32,
        0x3000..=0x303F // CJK symbols and punctuation
            | 0x3040..=0x30FF // kana
            | 0x3400..=0x4DBF // extension A
            | 0x4E00..=0x9FFF // unified ideographs
            | 0xAC00..=0xD7AF // hangul
            | 0xF900..=0xFAFF // compatibility ideographs
            | 0xFF00..=0xFFEF // full-width forms
            | 0x20000..=0x3FFFF // extensions B and later
    )
}

/// Today's date in the committer's local time zone, as `YYYY-MM-DD`.
///
/// `git var GIT_COMMITTER_IDENT` ends with `<unix seconds> <+hhmm>`, which gives
/// the local date without a time zone library. Only `release` needs this, and
/// it runs where git has an identity to commit with anyway.
pub fn today(root: &Path) -> Result<String> {
    let ident = output(command("git", root).args(["var", "GIT_COMMITTER_IDENT"]))?;
    let mut fields = ident.split_whitespace().rev();
    let (Some(offset), Some(seconds)) = (fields.next(), fields.next()) else {
        bail!("unexpected `git var GIT_COMMITTER_IDENT` output");
    };
    let seconds: i64 = seconds.parse().context("bad timestamp from git")?;
    let offset = parse_utc_offset(offset).context("bad time zone offset from git")?;
    let (y, m, d) = civil_from_days((seconds + offset).div_euclid(86_400));
    Ok(format!("{y:04}-{m:02}-{d:02}"))
}

/// The current time in UTC as RFC 3339, e.g. `2026-11-15T01:02:03Z`. Needs no
/// git identity, which CI runners do not have.
pub fn now_rfc3339() -> Result<String> {
    let seconds = std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .context("the system clock is before 1970")?
        .as_secs();
    Ok(rfc3339_utc(i64::try_from(seconds)?))
}

fn rfc3339_utc(seconds: i64) -> String {
    let (y, m, d) = civil_from_days(seconds.div_euclid(86_400));
    let of_day = seconds.rem_euclid(86_400);
    let (h, min, s) = (of_day / 3600, of_day % 3600 / 60, of_day % 60);
    format!("{y:04}-{m:02}-{d:02}T{h:02}:{min:02}:{s:02}Z")
}

/// Parses `+hhmm` / `-hhmm` into seconds.
fn parse_utc_offset(s: &str) -> Option<i64> {
    let (sign, digits) = match s.split_at_checked(1)? {
        ("+", d) => (1, d),
        ("-", d) => (-1, d),
        _ => return None,
    };
    if digits.len() != 4 || !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    let hours: i64 = digits[..2].parse().ok()?;
    let minutes: i64 = digits[2..].parse().ok()?;
    Some(sign * (hours * 3600 + minutes * 60))
}

/// Days since 1970-01-01 to a proleptic Gregorian date (Howard Hinnant's
/// `civil_from_days`).
fn civil_from_days(days: i64) -> (i64, u32, u32) {
    let z = days + 719_468;
    let era = z.div_euclid(146_097);
    let doe = z.rem_euclid(146_097);
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let y = yoe + era * 400 + i64::from(m <= 2);
    (y, m as u32, d as u32)
}

/// A release version: `X.Y.Z`, optionally with a pre-release suffix such as
/// `-alpha1` or `-beta2`. Stable versions sort after their pre-releases.
/// Build metadata is accepted and ignored, as SemVer says.
#[derive(Clone, Debug)]
pub struct Version {
    major: u64,
    minor: u64,
    patch: u64,
    pre: Vec<PreId>,
    text: String,
}

/// One dot-separated pre-release identifier. `alphaN`, `betaN` and `rcN`
/// compare by phase and then number, so alpha10 follows alpha9 rather than
/// sorting as text.
#[derive(Clone, Debug, PartialEq, Eq, PartialOrd, Ord)]
enum PreId {
    Numeric(u64),
    Alpha(u64),
    Beta(u64),
    Rc(u64),
    Text(String),
}

impl Version {
    /// A stable `major.minor.patch`, for tests and release-page fixtures.
    #[cfg(test)]
    pub fn new(major: u64, minor: u64, patch: u64) -> Self {
        Self {
            major,
            minor,
            patch,
            pre: Vec::new(),
            text: format!("{major}.{minor}.{patch}"),
        }
    }
}

impl std::fmt::Display for Version {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.text)
    }
}

impl PartialEq for Version {
    fn eq(&self, other: &Self) -> bool {
        self.cmp(other) == std::cmp::Ordering::Equal
    }
}

impl Eq for Version {}

impl PartialOrd for Version {
    fn partial_cmp(&self, other: &Self) -> Option<std::cmp::Ordering> {
        Some(self.cmp(other))
    }
}

impl Ord for Version {
    fn cmp(&self, other: &Self) -> std::cmp::Ordering {
        self.major
            .cmp(&other.major)
            .then_with(|| self.minor.cmp(&other.minor))
            .then_with(|| self.patch.cmp(&other.patch))
            .then_with(|| match (self.pre.is_empty(), other.pre.is_empty()) {
                (true, true) => std::cmp::Ordering::Equal,
                (true, false) => std::cmp::Ordering::Greater,
                (false, true) => std::cmp::Ordering::Less,
                (false, false) => self.pre.cmp(&other.pre),
            })
    }
}

/// Parses `X.Y.Z`, `X.Y.Z-alpha1`, `X.Y.Z-beta2` and the like. A leading `v`
/// is not accepted; callers strip it from tags.
pub fn parse_version(s: &str) -> Option<Version> {
    let core = s.split_once('+').map_or(s, |(core, _)| core);
    let (core, pre) = match core.split_once('-') {
        Some((core, pre)) if !pre.is_empty() => (core, Some(pre)),
        Some(_) => return None,
        None => (core, None),
    };
    let mut parts = core.split('.');
    let mut next = || -> Option<u64> {
        let part = parts.next()?;
        let canonical = part == "0" || !part.starts_with('0');
        if part.is_empty() || !canonical || !part.bytes().all(|b| b.is_ascii_digit()) {
            return None;
        }
        part.parse().ok()
    };
    let (major, minor, patch) = (next()?, next()?, next()?);
    if parts.next().is_some() {
        return None;
    }
    let pre = match pre {
        None => Vec::new(),
        Some(raw) => raw
            .split('.')
            .map(|id| {
                if id.is_empty() || !id.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') {
                    return None;
                }
                Some(pre_id(id))
            })
            .collect::<Option<Vec<_>>>()?,
    };
    Some(Version {
        major,
        minor,
        patch,
        pre,
        text: s.to_owned(),
    })
}

fn pre_id(id: &str) -> PreId {
    if id.bytes().all(|b| b.is_ascii_digit())
        && let Ok(number) = id.parse::<u64>()
    {
        return PreId::Numeric(number);
    }
    let (prefix, number) = match id.find(|c: char| c.is_ascii_digit()) {
        Some(split) => {
            let (prefix, digits) = id.split_at(split);
            if !digits.bytes().all(|b| b.is_ascii_digit()) {
                return PreId::Text(id.to_owned());
            }
            match digits.parse::<u64>() {
                Ok(number) => (prefix, number),
                Err(_) => return PreId::Text(id.to_owned()),
            }
        }
        None => (id, 0),
    };
    match prefix
        .trim_end_matches(['-', '_'])
        .to_ascii_lowercase()
        .as_str()
    {
        "alpha" | "a" => PreId::Alpha(number),
        "beta" | "b" => PreId::Beta(number),
        "rc" => PreId::Rc(number),
        _ => PreId::Text(id.to_owned()),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn days_convert_to_calendar_dates() {
        assert_eq!(civil_from_days(0), (1970, 1, 1));
        assert_eq!(civil_from_days(20_407), (2025, 11, 15));
        assert_eq!(civil_from_days(-1), (1969, 12, 31));
        assert_eq!(civil_from_days(11_016), (2000, 2, 29));
    }

    #[test]
    fn timestamps_format_as_rfc3339_utc() {
        assert_eq!(rfc3339_utc(0), "1970-01-01T00:00:00Z");
        assert_eq!(rfc3339_utc(1_763_168_523), "2025-11-15T01:02:03Z");
    }

    #[test]
    fn utc_offsets_parse_both_signs() {
        assert_eq!(parse_utc_offset("+0900"), Some(32_400));
        assert_eq!(parse_utc_offset("-0130"), Some(-5_400));
        assert_eq!(parse_utc_offset("0900"), None);
        assert_eq!(parse_utc_offset("+9"), None);
    }

    #[test]
    fn versions_need_three_canonical_numbers() {
        assert_eq!(parse_version("0.1.0"), Some(Version::new(0, 1, 0)));
        assert_eq!(parse_version("10.20.30"), Some(Version::new(10, 20, 30)));
        assert_eq!(parse_version("0.1"), None);
        assert_eq!(parse_version("0.1.0.4"), None);
        assert_eq!(parse_version("01.1.0"), None);
        assert_eq!(parse_version("v0.1.0"), None);
        assert_eq!(parse_version("0.1.0-"), None);
        assert_eq!(parse_version("0.1.0-alpha..1"), None);
    }

    #[test]
    fn pre_releases_follow_their_phase_number_and_then_stable() {
        let v = |s| parse_version(s).expect(s);
        assert!(v("0.8.4-alpha1") > v("0.8.3"));
        assert!(v("0.8.4-alpha2") > v("0.8.4-alpha1"));
        assert!(v("0.8.4-alpha10") > v("0.8.4-alpha9"));
        assert!(v("0.8.4-beta1") > v("0.8.4-alpha10"));
        assert!(v("0.8.4-beta2") > v("0.8.4-beta1"));
        assert!(v("0.8.4-rc1") > v("0.8.4-beta2"));
        assert!(v("0.8.4") > v("0.8.4-rc1"));
        assert!(v("0.8.5-alpha1") > v("0.8.4"));
        assert!(v("0.8.4-alpha1") > v("0.8.4-alpha.1"));
        assert_eq!(v("0.8.4-alpha1"), v("0.8.4-alpha-1"));
        assert_eq!(v("0.8.4-beta2+abc").to_string(), "0.8.4-beta2+abc");
    }

    #[test]
    fn cjk_detection_covers_han_and_full_width_punctuation() {
        assert!("\u{4E2D}\u{6587}".chars().all(is_cjk));
        assert!(is_cjk('\u{FF0C}'));
        assert!(is_cjk('\u{30AB}'));
        assert!(!"plain ascii - and é".chars().any(is_cjk));
    }
}
