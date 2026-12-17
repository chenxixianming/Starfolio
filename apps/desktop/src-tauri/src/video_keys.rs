// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! Global playback keys for the guide, captured with a low-level keyboard hook
//! in the elevated sync helper so they keep working while the game is in front.
//! The main page tells us when a guide video is visible. Only consume its
//! shortcuts while a game client owns the foreground window.

use std::cell::RefCell;
use std::collections::{HashMap, HashSet};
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
    CallNextHookEx, DispatchMessageW, GetForegroundWindow, GetMessageW, GetWindowThreadProcessId,
    KBDLLHOOKSTRUCT, MSG, SetWindowsHookExW, TranslateMessage, UnhookWindowsHookEx, WH_KEYBOARD_LL,
    WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP,
};

use crate::capture::service::GAME_PROCESSES;
use crate::win::capture::process_named;

/// Windows virtual-key codes; the page stores the same numbers.
#[derive(Clone, Copy, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Bindings {
    toggle: u32,
    backward: u32,
    forward: u32,
    next: u32,
}

impl Bindings {
    /// The four keys in the order the capture protocol carries them.
    pub fn values(self) -> [u32; 4] {
        [self.toggle, self.backward, self.forward, self.next]
    }

    pub fn from_values([toggle, backward, forward, next]: [u32; 4]) -> Self {
        Self {
            toggle,
            backward,
            forward,
            next,
        }
    }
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
pub enum Action {
    Toggle,
    Backward,
    Forward,
    Next,
}

impl Action {
    pub fn event(self) -> &'static str {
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
    /// A bound key stays with its original game PID, or passes through until
    /// release if pressed outside the game or with a modifier.
    static HELD: RefCell<HashMap<u32, Option<u32>>> = RefCell::new(HashMap::new());
}

/// Starts the hook; matched actions go on `actions` for the helper to report.
pub fn install(actions: mpsc::SyncSender<Action>) {
    if QUEUE.set(actions).is_err() {
        return;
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
        if (down || up) && handle_key(key, up, foreground_pid, can_capture) {
            return 1;
        }
    }
    // SAFETY: the parameters are the ones Windows passed to this hook.
    unsafe { CallNextHookEx(std::ptr::null_mut(), code, wparam, lparam) }
}

fn can_capture(pid: u32) -> bool {
    !modifiers_down() && process_named(pid, &GAME_PROCESSES)
}

fn handle_key(
    key: u32,
    up: bool,
    foreground: impl FnOnce() -> Option<u32>,
    allowed: impl FnOnce(u32) -> bool,
) -> bool {
    // Recheck focus for repeats and releases, including a key held across Alt+Tab.
    let held = HELD.with(|held| {
        let mut held = held.borrow_mut();
        if up {
            held.remove(&key)
        } else {
            held.get(&key).copied()
        }
    });
    if let Some(owner) = held {
        return owner.is_some_and(|pid| foreground() == Some(pid));
    }
    if up || !ENABLED.load(Ordering::Relaxed) || !ACTIVE.load(Ordering::Relaxed) {
        return false;
    }
    let Some(action) = action_for(key) else {
        return false;
    };
    // Only look up the executable on the first down of a bound shortcut.
    let owner = foreground().filter(|&pid| allowed(pid));
    HELD.with(|held| {
        held.borrow_mut().insert(key, owner);
    });
    if owner.is_none() {
        return false;
    }
    if let Some(queue) = QUEUE.get() {
        let _ = queue.try_send(action);
    }
    true
}

fn foreground_pid() -> Option<u32> {
    // SAFETY: GetForegroundWindow takes no arguments and returns a borrowed handle.
    let window = unsafe { GetForegroundWindow() };
    if window.is_null() {
        return None;
    }
    let mut pid = 0;
    // SAFETY: pid is writable for the call. A window lost during a switch returns zero.
    let thread = unsafe { GetWindowThreadProcessId(window, &raw mut pid) };
    (thread != 0 && pid != 0).then_some(pid)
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

pub fn valid(keys: &Bindings) -> bool {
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

/// The app's bindings and master switch, applied without a restart.
pub fn set_bindings(keys: Bindings, enabled: bool) -> bool {
    if !valid(&keys) {
        return false;
    }
    TOGGLE.store(keys.toggle, Ordering::Relaxed);
    BACKWARD.store(keys.backward, Ordering::Relaxed);
    FORWARD.store(keys.forward, Ordering::Relaxed);
    NEXT.store(keys.next, Ordering::Relaxed);
    ENABLED.store(enabled, Ordering::Relaxed);
    true
}

/// Whether a guide video is on screen; only then may the hook swallow keys.
pub fn set_active(active: bool) {
    ACTIVE.store(active, Ordering::Relaxed);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn shortcuts_follow_game_focus_even_across_a_held_key() {
        let game = Some(100);
        let editor = Some(200);
        let allowed = |pid| Some(pid) == game;
        let down = |focus| handle_key(VK_LEFT as u32, false, || focus, allowed);
        let up = |focus| handle_key(VK_LEFT as u32, true, || focus, allowed);
        set_active(true);

        // No foreground window, or a press begun in another application.
        assert!(!down(None));
        assert!(!up(None));
        assert!(!down(editor));
        assert!(!down(game));
        assert!(!up(game));

        // Switching away must let repeats and releases reach the new window.
        assert!(down(game));
        assert!(down(game));
        assert!(!down(editor));
        assert!(!up(editor));
        assert!(down(game));
        assert!(!up(None));
        assert!(down(game));
        assert!(up(game));
        set_active(false);
        assert!(!down(game));
        assert!(!up(game));
    }

    #[test]
    fn default_keys_are_distinct_and_valid() {
        let keys = Bindings::default();
        assert!(valid(&keys));
        assert_eq!(Bindings::from_values(keys.values()).values(), keys.values());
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
