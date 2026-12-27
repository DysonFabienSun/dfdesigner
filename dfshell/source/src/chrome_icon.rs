use windows::Win32::{
    Graphics::Gdi::{
        BI_RGB, BITMAP, BITMAPINFO, BITMAPINFOHEADER, DIB_RGB_COLORS, DeleteObject, GetDC,
        GetDIBits, GetObjectW, ReleaseDC,
    },
    UI::WindowsAndMessaging::{GetIconInfo, ICONINFO, IDI_APPLICATION, LoadIconW},
};

/// Convert the shared Windows application icon to the ICO format for the caption document.
pub(super) fn stock_icon() -> Option<Vec<u8>> {
    let mut info = ICONINFO::default();
    unsafe {
        let icon = LoadIconW(None, IDI_APPLICATION).ok()?;
        GetIconInfo(icon, &mut info).ok()?;
        let result = copy_icon(&info);
        let _ = DeleteObject(info.hbmColor.into());
        let _ = DeleteObject(info.hbmMask.into());
        result
    }
}

unsafe fn copy_icon(info: &ICONINFO) -> Option<Vec<u8>> {
    let mut image = BITMAP::default();
    let got_bitmap = unsafe {
        GetObjectW(
            info.hbmColor.into(),
            size_of::<BITMAP>() as i32,
            Some(std::ptr::from_mut(&mut image).cast()),
        )
    };
    let width = image.bmWidth;
    let height = image.bmHeight;
    if got_bitmap == 0 || !(1..=256).contains(&width) || !(1..=256).contains(&height) {
        return None;
    }

    let mut dib = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
            biSize: size_of::<BITMAPINFOHEADER>() as u32,
            biWidth: width,
            biHeight: height,
            biPlanes: 1,
            biBitCount: 32,
            biCompression: BI_RGB.0,
            ..Default::default()
        },
        ..Default::default()
    };
    let mut pixels = vec![0u8; (width * height * 4) as usize];
    let mut mask = vec![0u8; (((width + 31) / 32) * 4 * height) as usize];
    let mut mask_info = MonoBitmap {
        header: BITMAPINFOHEADER {
            biBitCount: 1,
            biClrUsed: 2,
            ..dib.bmiHeader
        },
        colors: [0, 0x00ff_ffff],
    };
    unsafe {
        let dc = GetDC(None);
        if dc.0.is_null() {
            return None;
        }
        let copied = GetDIBits(
            dc,
            info.hbmColor,
            0,
            height as u32,
            Some(pixels.as_mut_ptr().cast()),
            &mut dib,
            DIB_RGB_COLORS,
        );
        let mask_lines = GetDIBits(
            dc,
            info.hbmMask,
            0,
            height as u32,
            Some(mask.as_mut_ptr().cast()),
            std::ptr::from_mut(&mut mask_info).cast(),
            DIB_RGB_COLORS,
        );
        ReleaseDC(None, dc);
        if copied != height {
            return None;
        }
        if mask_lines != height {
            mask.fill(0);
        }
    }

    // Older icons carry transparency only in the one-bit mask.
    if !pixels.chunks_exact(4).any(|pixel| pixel[3] != 0) {
        let stride = (((width + 31) / 32) * 4) as usize;
        for (index, pixel) in pixels.chunks_exact_mut(4).enumerate() {
            let (row, x) = (index / width as usize, index % width as usize);
            pixel[3] = if mask[row * stride + x / 8] & (0x80 >> (x % 8)) != 0 {
                0
            } else {
                255
            };
        }
    }
    let mut ico = vec![
        0,
        0,
        1,
        0,
        1,
        0,
        width as u8,
        height as u8,
        0,
        0,
        1,
        0,
        32,
        0,
    ];
    ico.extend(((40 + pixels.len() + mask.len()) as u32).to_le_bytes());
    ico.extend(22u32.to_le_bytes());
    ico.extend(40u32.to_le_bytes());
    ico.extend(width.to_le_bytes());
    ico.extend((height * 2).to_le_bytes());
    ico.extend(1u16.to_le_bytes());
    ico.extend(32u16.to_le_bytes());
    ico.extend([0u8; 24]);
    ico.extend(pixels);
    ico.extend(mask);
    Some(ico)
}

#[repr(C)]
struct MonoBitmap {
    header: BITMAPINFOHEADER,
    colors: [u32; 2],
}
