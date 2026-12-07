// SPDX-License-Identifier: MIT
// Copyright (c) 2026 chenxixianming

//! The small always-on-top window that floats over a borderless game.

use std::sync::Mutex;

use tauri::{
    AppHandle, LogicalSize, Manager, PhysicalPosition, PhysicalSize, State, WebviewWindow,
};
use windows_sys::Win32::Foundation::RECT;
use windows_sys::Win32::UI::WindowsAndMessaging::{SPI_GETWORKAREA, SystemParametersInfoW};

const MINI_WIDTH: f64 = 529.0;
const MINI_HEIGHT: f64 = 300.0;
const NORMAL_MIN_WIDTH: f64 = 900.0;
const NORMAL_MIN_HEIGHT: f64 = 600.0;

#[derive(Default)]
pub struct Mini {
    normal: Mutex<Option<Normal>>,
}

struct Normal {
    position: PhysicalPosition<i32>,
    size: PhysicalSize<u32>,
    maximized: bool,
}

#[tauri::command]
pub fn set_mini(app: AppHandle, mini: State<'_, Mini>, on: bool) -> Result<(), String> {
    let window = app
        .get_webview_window("main")
        .ok_or_else(|| "main window missing".to_owned())?;
    let mut normal = mini
        .normal
        .lock()
        .unwrap_or_else(|poisoned| poisoned.into_inner());
    if on {
        enter(&window, &mut normal)
    } else {
        leave(&window, &mut normal)
    }
}

fn enter(window: &WebviewWindow, normal: &mut Option<Normal>) -> Result<(), String> {
    if normal.is_some() {
        return Ok(());
    }
    let maximized = window.is_maximized().map_err(display)?;
    if maximized {
        window.unmaximize().map_err(display)?;
    }
    let position = window.outer_position().map_err(display)?;
    let size = window.outer_size().map_err(display)?;
    *normal = Some(Normal {
        position,
        size,
        maximized,
    });

    window
        .set_min_size(Some(LogicalSize::new(MINI_WIDTH, MINI_HEIGHT)))
        .map_err(display)?;
    window.set_resizable(false).map_err(display)?;
    window
        .set_size(LogicalSize::new(MINI_WIDTH, MINI_HEIGHT))
        .map_err(display)?;
    window.set_always_on_top(true).map_err(display)?;
    position_bottom_left(window)?;
    Ok(())
}

fn leave(window: &WebviewWindow, normal: &mut Option<Normal>) -> Result<(), String> {
    let Some(saved) = normal.take() else {
        return Ok(());
    };
    window.set_always_on_top(false).map_err(display)?;
    window.set_resizable(true).map_err(display)?;
    window
        .set_min_size(Some(LogicalSize::new(NORMAL_MIN_WIDTH, NORMAL_MIN_HEIGHT)))
        .map_err(display)?;
    if saved.maximized {
        window.maximize().map_err(display)?;
    } else {
        window.set_size(saved.size).map_err(display)?;
        window.set_position(saved.position).map_err(display)?;
    }
    Ok(())
}

/// The primary monitor's work area, so the taskbar does not cover the window.
fn position_bottom_left(window: &WebviewWindow) -> Result<(), String> {
    let mut work = RECT::default();
    // SAFETY: `work` is a valid writable RECT for the duration of the call.
    let ok = unsafe {
        SystemParametersInfoW(SPI_GETWORKAREA, 0, std::ptr::addr_of_mut!(work).cast(), 0)
    };
    if ok == 0 {
        // No work area is unusual; leave the window where it is rather than
        // putting it somewhere arbitrary.
        return Ok(());
    }
    let scale = window.scale_factor().map_err(display)?;
    let height = (MINI_HEIGHT * scale).round() as i32;
    window
        .set_position(PhysicalPosition::new(work.left, work.bottom - height))
        .map_err(display)
}

fn display(error: impl std::fmt::Display) -> String {
    error.to_string()
}
