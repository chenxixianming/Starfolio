// SPDX-License-Identifier: MIT
// Copyright (c) 2026 Capybara_sea

//! The addresses the guide child may load and the small validations around
//! them. Bilibili owns the pages; this module keeps the viewer to the pages
//! the product promises: official login, video search and video watching.

use tauri::Url;

use super::VideoError;

pub const HOME: &str = "https://www.bilibili.com/";
pub const LOGIN: &str = "https://passport.bilibili.com/login";
pub const SEARCH: &str = "https://search.bilibili.com/video";

const MAX_KEYWORD_CHARS: usize = 200;
const MAX_PAGE: u32 = 50;
const MAX_PART: u32 = 2000;

/// A video search, with the keyword encoded exactly once.
pub fn search_url(keyword: &str, page: u32) -> Result<Url, VideoError> {
    let keyword = keyword.trim();
    if keyword.is_empty() || keyword.chars().count() > MAX_KEYWORD_CHARS {
        return Err(VideoError::new("INVALID_INPUT"));
    }
    let page = page.clamp(1, MAX_PAGE).to_string();
    let mut url = Url::parse(SEARCH).map_err(|_| VideoError::new("INVALID_INPUT"))?;
    url.query_pairs_mut()
        .append_pair("keyword", keyword)
        .append_pair("page", &page);
    Ok(url)
}

/// The official watch page for one part.
pub fn watch_url(bvid: &str, part: u32) -> Result<Url, VideoError> {
    if !valid_bvid(bvid) || !(1..=MAX_PART).contains(&part) {
        return Err(VideoError::new("INVALID_INPUT"));
    }
    Url::parse(&format!("https://www.bilibili.com/video/{bvid}/?p={part}"))
        .map_err(|_| VideoError::new("INVALID_INPUT"))
}

pub fn valid_bvid(bvid: &str) -> bool {
    let bytes = bvid.as_bytes();
    bytes.len() == 12
        && bvid.starts_with("BV")
        && bytes[2..].iter().all(|byte| byte.is_ascii_alphanumeric())
}

/// A top-level address the child may navigate to. Subresources are left to
/// the page and its own CSP.
pub fn allowed(url: &Url) -> bool {
    if url.scheme() != "https"
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port_or_known_default() != Some(443)
    {
        return false;
    }
    let Some(host) = url.host_str() else {
        return false;
    };
    let host = host.to_ascii_lowercase();
    if !(host == "bilibili.com"
        || host.ends_with(".bilibili.com")
        || host == "b23.tv"
        || host == "bili2233.cn")
    {
        return false;
    }
    match host.as_str() {
        "passport.bilibili.com" => {
            let path = url.path();
            path == "/login"
                || path.starts_with("/login/")
                || path.starts_with("/account/")
                || path.starts_with("/oauth/")
        }
        "search.bilibili.com" => url.path() == "/video" || url.path().starts_with("/video/"),
        "www.bilibili.com" | "m.bilibili.com" => {
            let path = url.path();
            path == "/" || path.starts_with("/video/") || path.starts_with("/blackboard/")
        }
        "b23.tv" | "bili2233.cn" => true,
        _ => false,
    }
}

/// Whether this is an ordinary Bilibili video page and its BVID.
pub fn video_bvid(url: &Url) -> Option<&str> {
    if !matches!(url.host_str(), Some("www.bilibili.com" | "m.bilibili.com")) {
        return None;
    }
    let rest = url.path().strip_prefix("/video/")?;
    let bvid = rest.split('/').next()?;
    valid_bvid(bvid).then_some(bvid)
}

/// The 1-based part in a watch URL; 1 when absent or invalid.
pub fn part_from_url(url: &Url) -> u32 {
    url.query_pairs()
        .find(|(key, _)| key == "p")
        .and_then(|(_, value)| value.parse::<u32>().ok())
        .filter(|part| (1..=MAX_PART).contains(part))
        .unwrap_or(1)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(text: &str) -> Url {
        Url::parse(text).expect("test url")
    }

    #[test]
    fn search_encodes_reserved_characters_once() {
        let url = search_url("a&b=c #d \u{539f}\u{795e}", 2).expect("search");
        assert_eq!(url.host_str(), Some("search.bilibili.com"));
        assert_eq!(url.path(), "/video");
        let pairs: Vec<_> = url.query_pairs().into_owned().collect();
        assert_eq!(
            pairs,
            [
                ("keyword".to_owned(), "a&b=c #d \u{539f}\u{795e}".to_owned()),
                ("page".to_owned(), "2".to_owned())
            ]
        );
        assert!(!url.as_str().contains("%2520"));
    }

    #[test]
    fn empty_and_oversized_keywords_are_rejected() {
        assert!(search_url("   ", 1).is_err());
        assert!(search_url(&"x".repeat(MAX_KEYWORD_CHARS + 1), 1).is_err());
    }

    #[test]
    fn only_the_promised_pages_are_allowed() {
        for good in [
            "https://www.bilibili.com/",
            "https://www.bilibili.com/video/BV1vjkXzhEKC/",
            "https://m.bilibili.com/video/BV1vjkXzhEKC/",
            "https://search.bilibili.com/video?keyword=x",
            "https://passport.bilibili.com/login",
            "https://passport.bilibili.com/login/exit/v2",
            "https://b23.tv/abc",
            "https://www.bilibili.com/blackboard/activity.html",
        ] {
            assert!(allowed(&url(good)), "{good}");
        }
        for bad in [
            "http://www.bilibili.com/video/BV1vjkXzhEKC/",
            "https://www.bilibili.com.evil.com/video/BV1vjkXzhEKC/",
            "https://evilbilibili.com/video/BV1vjkXzhEKC/",
            "https://www.bilibili.com@evil.com/video/BV1vjkXzhEKC/",
            "https://www.bilibili.com:8443/video/BV1vjkXzhEKC/",
            "https://www.bilibili.com/live/123",
            "https://search.bilibili.com/all?keyword=x",
            "https://search.bilibili.com/video/../all",
            "https://space.bilibili.com/1",
            "tauri://localhost/",
            "file:///C:/secret",
            "javascript:alert(1)",
            "https://b23.tv.evil.com/abc",
        ] {
            assert!(!allowed(&url(bad)), "{bad}");
        }
    }

    #[test]
    fn watch_urls_carry_a_valid_bvid_and_part() {
        let watch = watch_url("BV1vjkXzhEKC", 2).expect("watch");
        assert_eq!(watch.path(), "/video/BV1vjkXzhEKC/");
        assert_eq!(part_from_url(&watch), 2);
        assert_eq!(video_bvid(&watch), Some("BV1vjkXzhEKC"));
        assert!(watch_url("BV1", 1).is_err());
        assert!(watch_url("BV1vjkXzhEKC", 0).is_err());
        assert_eq!(
            video_bvid(&url("https://www.bilibili.com/video/BV1vjkXzhEKC/")),
            Some("BV1vjkXzhEKC")
        );
        assert_eq!(
            video_bvid(&url("https://www.bilibili.com/bangumi/play/ep1")),
            None
        );
    }

    #[test]
    fn bvids_are_exactly_ten_alphanumerics() {
        assert!(valid_bvid("BV1vjkXzhEKC"));
        assert!(!valid_bvid("BV1vjkXzhEK"));
        assert!(!valid_bvid("BV1vjkXzhEKC/"));
        assert!(!valid_bvid("av123"));
        assert!(!valid_bvid("BV1vjkXzhEK-"));
    }
}
