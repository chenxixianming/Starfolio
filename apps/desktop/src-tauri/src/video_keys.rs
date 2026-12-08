// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! Global playback keys for the guide, captured with a low-level keyboard hook
//! so they keep working while the game is in front. Only the main page decides
//! whether a video is on screen; until then every key passes through.

use std::cell::RefCell;
use std::collections::HashSet;
use std::sync::atomic::{AtomicBool, AtomicU32, Ordering};
use std::sync::{OnceLock, mpsc};
use std::thread;

use serde::Deserialize;
use windows_sys::Win32::Foundation::{LPARAM, LRESULT, WPARAM};
use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
use windows_sys::Win32::UI::Input::KeyboardAndMouse::{
    GetAsyncKeyState, VK_CAPITAL, VK_CONTROL, VK_DOWN, VK_ESCAPE, VK_LCONTROL, VK_LEFT, VK_LMENU,
    VK_LSHIFT, VK_LWIN, VK_MENU, VK_RCONTROL, VK_RIGHT, VK_RMENU, VK_RSHIFT, VK_RWIN, VK_SHIFT,
};
use windows_sys::Win32::UI::WindowsAndMessaging::{
    CallNextHookEx, DispatchMessageW, GetMessageW, KBDLLHOOKSTRUCT, MSG, SetWindowsHookExW,
    TranslateMessage, UnhookWindowsHookEx, WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN,
    WM_SYSKEYUP,
};

const EVENT: &str = "video-hotkey";

/// Windows virtual-key codes; the page stores the same numbers.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bindings {
    toggle: u32,
    backward: u32,
    forward: u32,
    next: u32,
}

impl Default for Bindings {
    fn default() -> Self {
        Self {
            toggle: VK_CAPITAL as u32,
            backward: VK_LEFT as u32,
            forward: VK_RIGHT as u32,
            next: VK_DOWN as u32,
        }
    }
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
enum Action {
    Toggle,
    Backward,
    Forward,
    Next,
}

impl Action {
    fn event(self) -> &'static str {
        match self {
            Self::Toggle => "toggle",
            Self::Backward => "backward",
            Self::Forward => "forward",
            Self::Next => "next",
        }
    }
}

static TOGGLE: AtomicU32 = AtomicU32::new(VK_CAPITAL as u32);
static BACKWARD: AtomicU32 = AtomicU32::new(VK_LEFT as u32);
static FORWARD: AtomicU32 = AtomicU32::new(VK_RIGHT as u32);
static NEXT: AtomicU32 = AtomicU32::new(VK_DOWN as u32);
static ENABLED: AtomicBool = AtomicBool::new(true);
static ACTIVE: AtomicBool = AtomicBool::new(false);

static QUEUE: OnceLock<mpsc::SyncSender<Action>> = OnceLock::new();

thread_local! {
    /// Keys whose down event was swallowed, so their repeats and key-up stay swallowed too.
    static HELD: RefCell<HashSet<u32>> = RefCell::new(HashSet::new());
}

/// Starts the hook and the thread that turns its actions into page events.
pub fn install(app: &tauri::AppHandle) {
    let (send, receive) = mpsc::sync_channel(12);
    if QUEUE.set(send).is_err() {
        return;
    }
    let handle = app.clone();
    if let Err(err) = thread::Builder::new()
        .name("video-key-events".to_owned())
        .spawn(move || {
            while let Ok(action) = receive.recv() {
                if let Err(err) = crate::events::emit_main(&handle, EVENT, action.event()) {
                    tracing::warn!(%err, "could not send a video key");
                }
            }
        })
    {
        tracing::warn!(%err, "could not start the video key worker");
    }
    if let Err(err) = thread::Builder::new()
        .name("video-key-hook".to_owned())
        .spawn(hook_thread)
    {
        tracing::warn!(%err, "could not start the video key hook");
    }
}

fn hook_thread() {
    // SAFETY: a null module name asks for this process's own module, which is
    // where the hook callback lives.
    let module = unsafe { GetModuleHandleW(std::ptr::null()) };
    // SAFETY: the callback has the required signature, the module stays loaded
    // for the process's life, and thread 0 makes the hook global.
    let hook = unsafe { SetWindowsHookExW(WH_KEYBOARD_LL, Some(callback), module, 0) };
    if hook.is_null() {
        tracing::warn!("could not install the low-level keyboard hook");
        return;
    }
    let mut message = MSG::default();
    loop {
        // SAFETY: the message is owned here and a null window asks for this
        // thread's messages.
        let result = unsafe { GetMessageW(&mut message, std::ptr::null_mut(), 0, 0) };
        if result <= 0 {
            break;
        }
        // SAFETY: the message came from GetMessageW and is still owned here.
        unsafe {
            let _ = TranslateMessage(&message);
            let _ = DispatchMessageW(&message);
        }
    }
    // SAFETY: the hook was installed by this thread and is no longer used.
    unsafe {
        let _ = UnhookWindowsHookEx(hook);
    }
}

unsafe extern "system" fn callback(code: i32, wparam: WPARAM, lparam: LPARAM) -> LRESULT {
    if code >= 0 {
        // SAFETY: for a non-negative code Windows passes a KBDLLHOOKSTRUCT.
        let key = unsafe { (*(lparam as *const KBDLLHOOKSTRUCT)).vkCode };
        let message = wparam as u32;
        let down = message == WM_KEYDOWN || message == WM_SYSKEYDOWN;
        let up = message == WM_KEYUP || message == WM_SYSKEYUP;
        if handle(key, down, up) {
            return 1;
        }
    }
    // SAFETY: the parameters are the ones Windows passed to this hook.
    unsafe { CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam) }
}

fn handle(key: u32, down: bool, up: bool) -> bool {
    if up {
        return HELD.with(|held| held.borrow_mut().remove(&key));
    }
    if !down {
        return false;
    }
    if HELD.with(|held| held.borrow().contains(&key)) {
        return true;
    }
    if !ENABLED.load(Ordering::Relaxed) || !ACTIVE.load(Ordering::Relaxed) || modifiers_down() {
        return false;
    }
    let Some(action) = action_for(key) else {
        return false;
    };
    HELD.with(|held| {
        held.borrow_mut().insert(key);
    });
    if let Some(queue) = QUEUE.get() {
        let _ = queue.try_send(action);
    }
    true
}

fn modifiers_down() -> bool {
    [
        VK_CONTROL,
        VK_SHIFT,
        VK_MENU,
        VK_LWIN,
        VK_RWIN,
        VK_LCONTROL,
        VK_RCONTROL,
        VK_LSHIFT,
        VK_RSHIFT,
        VK_LMENU,
        VK_RMENU,
    ]
    .into_iter()
    .any(|key| {
        // SAFETY: GetAsyncKeyState only reads the key's current state.
        unsafe { GetAsyncKeyState(i32::from(key)) < 0 }
    })
}

fn action_for(key: u32) -> Option<Action> {
    let keys = Bindings {
        toggle: TOGGLE.load(Ordering::Relaxed),
        backward: BACKWARD.load(Ordering::Relaxed),
        forward: FORWARD.load(Ordering::Relaxed),
        next: NEXT.load(Ordering::Relaxed),
    };
    action_for_keys(&keys, key)
}

fn action_for_keys(keys: &Bindings, key: u32) -> Option<Action> {
    if key == keys.toggle {
        Some(Action::Toggle)
    } else if key == keys.backward {
        Some(Action::Backward)
    } else if key == keys.forward {
        Some(Action::Forward)
    } else if key == keys.next {
        Some(Action::Next)
    } else {
        None
    }
}

fn valid(keys: &Bindings) -> bool {
    let all = [keys.toggle, keys.backward, keys.forward, keys.next];
    let modifiers = [
        VK_CONTROL as u32,
        VK_SHIFT as u32,
        VK_MENU as u32,
        VK_LWIN as u32,
        VK_RWIN as u32,
        VK_LCONTROL as u32,
        VK_RCONTROL as u32,
        VK_LSHIFT as u32,
        VK_RSHIFT as u32,
        VK_LMENU as u32,
        VK_RMENU as u32,
    ];
    all.iter().all(|&key| {
        (7..=0xFE).contains(&key) && key != VK_ESCAPE as u32 && !modifiers.contains(&key)
    }) && all.iter().copied().collect::<HashSet<u32>>().len() == all.len()
}

/// The page's bindings and master switch, applied without a restart.
#[tauri::command]
pub fn set_video_hotkeys(keys: Bindings, enabled: bool) -> Result<(), &'static str> {
    if !valid(&keys) {
        return Err("input");
    }
    TOGGLE.store(keys.toggle, Ordering::Relaxed);
    BACKWARD.store(keys.backward, Ordering::Relaxed);
    FORWARD.store(keys.forward, Ordering::Relaxed);
    NEXT.store(keys.next, Ordering::Relaxed);
    ENABLED.store(enabled, Ordering::Relaxed);
    Ok(())
}

/// Whether a guide video is on screen; only then may the hook swallow keys.
#[tauri::command]
pub fn set_video_hotkeys_active(active: bool) {
    ACTIVE.store(active, Ordering::Relaxed);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn default_keys_are_distinct_and_valid() {
        assert!(valid(&Bindings::default()));
    }

    #[test]
    fn duplicates_modifiers_and_escape_are_rejected() {
        let duplicate = Bindings {
            forward: VK_LEFT as u32,
            ..Bindings::default()
        };
        assert!(!valid(&duplicate));
        let modifier = Bindings {
            next: VK_CONTROL as u32,
            ..Bindings::default()
        };
        assert!(!valid(&modifier));
        let escape = Bindings {
            next: VK_ESCAPE as u32,
            ..Bindings::default()
        };
        assert!(!valid(&escape));
    }

    #[test]
    fn actions_follow_their_bindings() {
        let keys = Bindings::default();
        assert_eq!(
            action_for_keys(&keys, VK_CAPITAL as u32),
            Some(Action::Toggle)
        );
        assert_eq!(
            action_for_keys(&keys, VK_LEFT as u32),
            Some(Action::Backward)
        );
        assert_eq!(
            action_for_keys(&keys, VK_RIGHT as u32),
            Some(Action::Forward)
        );
        assert_eq!(action_for_keys(&keys, VK_DOWN as u32), Some(Action::Next));
        assert_eq!(action_for_keys(&keys, 0x41), None);
    }
}
