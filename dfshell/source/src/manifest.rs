use serde::{Deserialize, Deserializer};
use std::{
    ffi::OsString,
    fs,
    path::{Path, PathBuf},
};
use url::Url;

#[derive(Debug, Clone)]
pub struct Manifest {
    pub path: PathBuf,
    pub id: String,
    pub title: String,
    pub icon: Option<PathBuf>,
    pub url: Url,
    pub port: u16,
    pub backend: Backend,
    pub storage_root: PathBuf,
    pub window: Window,
}

#[derive(Debug, Clone)]
pub struct Backend {
    pub launch: Option<Launch>,
    pub ready_path: String,
    pub timeout_ms: u64,
}

#[derive(Debug, Clone)]
pub struct Launch {
    pub program: PathBuf,
    pub args: Vec<String>,
    pub cwd: PathBuf,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(default, rename_all = "camelCase", deny_unknown_fields)]
pub struct Window {
    pub width: u32,
    pub height: u32,
    pub title_bar: TitleBar,
    pub theme: Theme,
    #[serde(deserialize_with = "optional")]
    pub caption_color: Option<Color>,
    #[serde(deserialize_with = "optional")]
    pub text_color: Option<Color>,
    #[serde(deserialize_with = "optional")]
    pub background_color: Option<Color>,
    #[serde(deserialize_with = "optional")]
    pub foreground_color: Option<Color>,
    #[serde(deserialize_with = "optional")]
    pub title_bar_file: Option<PathBuf>,
}

impl Default for Window {
    fn default() -> Self {
        Self {
            width: 1100,
            height: 740,
            title_bar: TitleBar::Native,
            theme: Theme::System,
            caption_color: None,
            text_color: None,
            background_color: None,
            foreground_color: None,
            title_bar_file: None,
        }
    }
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum TitleBar {
    #[default]
    Native,
    Html,
}

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Theme {
    #[default]
    System,
    Light,
    Dark,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub struct Color(pub u32);

impl<'de> Deserialize<'de> for Color {
    fn deserialize<D: Deserializer<'de>>(decoder: D) -> Result<Self, D::Error> {
        let value = String::deserialize(decoder)?;
        let hex = value
            .strip_prefix('#')
            .filter(|x| x.len() == 6 && x.bytes().all(|b| b.is_ascii_hexdigit()))
            .ok_or_else(|| serde::de::Error::custom("expected #RRGGBB"))?;
        let rgb = u32::from_str_radix(hex, 16).map_err(serde::de::Error::custom)?;
        Ok(Self(((rgb & 0xff) << 16) | (rgb & 0xff00) | (rgb >> 16)))
    }
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct Input {
    version: u32,
    id: String,
    title: String,
    url: String,
    backend: BackendInput,
    #[serde(default, deserialize_with = "optional")]
    icon: Option<String>,
    #[serde(default, deserialize_with = "optional")]
    storage_dir: Option<String>,
    #[serde(default)]
    window: Window,
}

#[derive(Default, Deserialize)]
enum Mode {
    #[default]
    #[serde(rename = "managed")]
    Managed,
    #[serde(rename = "attach")]
    Attach,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase", deny_unknown_fields)]
struct BackendInput {
    #[serde(default)]
    mode: Mode,
    #[serde(default, deserialize_with = "optional")]
    program: Option<String>,
    #[serde(default, deserialize_with = "optional")]
    args: Option<Vec<String>>,
    #[serde(default, deserialize_with = "optional")]
    cwd: Option<String>,
    #[serde(default, deserialize_with = "optional")]
    ready_path: Option<String>,
    #[serde(default = "default_timeout")]
    timeout_ms: u64,
}

fn optional<'de, D: Deserializer<'de>, T: Deserialize<'de>>(
    deserializer: D,
) -> Result<Option<T>, D::Error> {
    T::deserialize(deserializer).map(Some)
}

fn default_timeout() -> u64 {
    15_000
}

impl Manifest {
    pub fn load(path: &Path) -> Result<Self, String> {
        let path = std::path::absolute(path).map_err(|e| format!("{}: {e}", path.display()))?;
        let source = fs::read_to_string(&path).map_err(|e| format!("{}: {e}", path.display()))?;
        Self::parse(path.clone(), &source).map_err(|e| format!("{}: {e}", path.display()))
    }

    fn parse(path: PathBuf, source: &str) -> Result<Self, String> {
        let mut decoder = serde_json::Deserializer::from_str(source);
        let input: Input =
            serde_path_to_error::deserialize(&mut decoder).map_err(|e| e.to_string())?;
        decoder.end().map_err(|e| e.to_string())?;
        if input.version != 1 {
            return Err(format!("version: expected 1, got {}", input.version));
        }
        let segments: Vec<_> = input.id.split('.').collect();
        if input.id.len() > 128
            || segments.len() < 2
            || segments
                .iter()
                .any(|s| s.is_empty() || !s.bytes().all(|c| c.is_ascii_alphanumeric()))
        {
            return Err("id: expected at least two dot-separated ASCII alphanumeric segments, at most 128 bytes".into());
        }
        if input.title.trim().is_empty() || input.title.contains('\0') {
            return Err("title: expected nonblank text without NUL".into());
        }
        let (url, port) = loopback_url(&input.url)?;
        let base = path
            .parent()
            .ok_or("Manifest must have a parent directory")?;
        let icon = input
            .icon
            .as_deref()
            .map(|icon| resolve(base, "icon", icon))
            .transpose()?;
        if icon
            .as_ref()
            .is_some_and(|p| !p.extension().is_some_and(|e| e.eq_ignore_ascii_case("ico")))
        {
            return Err("icon: expected an .ico path".into());
        }
        let storage_root = input
            .storage_dir
            .as_deref()
            .map(|p| resolve(base, "storageDir", p))
            .transpose()?
            .unwrap_or_else(|| base.join(".dfshell"));
        let backend = input.backend.resolve(base, &url)?;
        let mut window = input.window;
        if let Some(file) = &window.title_bar_file {
            if window.title_bar != TitleBar::Html {
                return Err("window.titleBarFile: requires HTML title bar".into());
            }
            let file = file
                .to_str()
                .ok_or("window.titleBarFile: expected a UTF-8 path")?;
            let path = Path::new(file);
            if path.is_absolute()
                || path.has_root()
                || matches!(
                    path.components().next(),
                    Some(std::path::Component::Prefix(_))
                )
            {
                return Err("window.titleBarFile: expected a path relative to the manifest".into());
            }
            window.title_bar_file = Some(resolve(base, "window.titleBarFile", file)?);
        }
        if window.title_bar == TitleBar::Html
            && (window.caption_color.is_some() || window.text_color.is_some())
        {
            return Err("window.captionColor and window.textColor require native title bar".into());
        }
        let window = Window {
            width: window.width.max(360),
            height: window.height.max(240),
            ..window
        };
        Ok(Self {
            path,
            id: input.id,
            title: input.title,
            icon,
            url,
            port,
            backend,
            storage_root,
            window,
        })
    }
}

fn loopback_url(value: &str) -> Result<(Url, u16), String> {
    let error = || "url: expected http://127.0.0.1:<explicit port>/path".to_string();
    let tail = value.strip_prefix("http://127.0.0.1:").ok_or_else(error)?;
    let (port, _) = tail.split_once('/').ok_or_else(error)?;
    if !port.bytes().all(|b| b.is_ascii_digit())
        || value.contains('\\')
        || value.chars().any(|ch| ch.is_ascii_control())
    {
        return Err(error());
    }
    let port = port
        .parse::<u16>()
        .ok()
        .filter(|p| *p > 0)
        .ok_or_else(error)?;
    let url = Url::parse(value).map_err(|_| error())?;
    Ok((url, port))
}

impl BackendInput {
    fn resolve(self, base: &Path, url: &Url) -> Result<Backend, String> {
        let launch = match self.mode {
            Mode::Attach => {
                if self.program.is_some() || self.args.is_some() || self.cwd.is_some() {
                    return Err("backend.mode: attach forbids backend.program, backend.args and backend.cwd".into());
                }
                None
            }
            Mode::Managed => {
                let program = self
                    .program
                    .ok_or("backend.program: required in managed mode")?;
                let program = resolve_program(base, &program)?;
                let args = self.args.unwrap_or_default();
                if args.iter().any(|arg| arg.contains('\0')) {
                    return Err("backend.args: NUL characters are forbidden".into());
                }
                let cwd = self
                    .cwd
                    .as_deref()
                    .map(|p| resolve(base, "backend.cwd", p))
                    .transpose()?
                    .unwrap_or_else(|| base.to_owned());
                Some(Launch { program, args, cwd })
            }
        };
        if !(1_000..=120_000).contains(&self.timeout_ms) {
            return Err("backend.timeoutMs: expected 1000–120000".into());
        }
        let ready_path = match self.ready_path {
            None => url.path().to_owned(),
            Some(path) => {
                let error =
                    "backend.readyPath: expected a same-origin absolute path without a fragment";
                if !path.starts_with('/')
                    || path.starts_with("//")
                    || path.contains(['\\', '#'])
                    || path.chars().any(|ch| ch.is_ascii_control())
                {
                    return Err(error.into());
                }
                let ready = url.join(&path).map_err(|_| error)?;
                if ready.origin() != url.origin() {
                    return Err(error.into());
                }
                let mut target = ready.path().to_owned();
                if let Some(query) = ready.query() {
                    target.push('?');
                    target.push_str(query);
                }
                target
            }
        };
        Ok(Backend {
            launch,
            ready_path,
            timeout_ms: self.timeout_ms,
        })
    }
}

fn resolve(base: &Path, field: &str, value: &str) -> Result<PathBuf, String> {
    let path = Path::new(value);
    if value.trim().is_empty()
        || value.contains('\0')
        || (!path.is_absolute()
            && (path.has_root()
                || matches!(
                    path.components().next(),
                    Some(std::path::Component::Prefix(_))
                )))
    {
        return Err(format!(
            "{field}: expected an absolute path or a path relative to the manifest"
        ));
    }
    Ok(base.join(path))
}

fn resolve_program(base: &Path, value: &str) -> Result<PathBuf, String> {
    resolve(base, "backend.program", value)?;
    let mut executable = OsString::from(value);
    let path = Path::new(value);
    if path.extension().is_none() {
        executable.push(".exe");
    } else if !path
        .extension()
        .is_some_and(|ext| ext.eq_ignore_ascii_case("exe"))
    {
        return Err("backend.program: expected a Windows .exe executable".into());
    }
    if value.contains(['/', '\\', ':']) || path.is_absolute() {
        return Ok(base.join(executable));
    }

    std::env::var_os("PATH")
        .into_iter()
        .flat_map(|paths| std::env::split_paths(&paths).collect::<Vec<_>>())
        .filter(|dir| dir.is_absolute())
        .map(|dir| dir.join(&executable))
        .find(|candidate| candidate.is_file())
        .ok_or_else(|| format!("backend.program: {value} could not be found on PATH"))
}

#[cfg(test)]
mod tests {
    use super::*;

    const VALID: &str = r#"{"version":1,"id":"Test.App","title":"Synthetic","url":"http://127.0.0.1:80/home?test=1","backend":{"program":"./tool.exe"}}"#;

    fn parse(value: &str) -> Result<Manifest, String> {
        Manifest::parse(PathBuf::from(r"C:\合成 app\app.json"), value)
    }

    #[test]
    fn manifest_defaults_and_unicode() {
        let manifest = parse(VALID).unwrap();
        assert_eq!(manifest.port, 80);
        assert_eq!(manifest.window.background_color, None);
        assert_eq!(manifest.window.foreground_color, None);
        assert_eq!(manifest.backend.ready_path, "/home");
        assert_eq!(manifest.backend.timeout_ms, 15_000);
        assert_eq!(
            manifest.storage_root,
            PathBuf::from(r"C:\合成 app\.dfshell")
        );
        assert_eq!(
            manifest.backend.launch.unwrap().cwd,
            PathBuf::from(r"C:\合成 app")
        );
        let unicode = VALID
            .replace("Synthetic", "合成")
            .replace("./tool.exe", "./程序.exe");
        assert_eq!(parse(&unicode).unwrap().title, "合成");
    }

    #[test]
    fn manifest_reports_malformed_unknown_duplicate_and_version() {
        assert!(parse("{").is_err());
        for (key, replacement, field) in [
            ("\"version\":1", "\"version\":2", "version"),
            ("\"version\":1", "\"version\":1.0", "version"),
            ("\"version\":1", "\"version\":1,\"version\":1", "version"),
            ("\"version\":1", "\"version\":1,\"extra\":1", "extra"),
            ("\"program\":", "\"timeoutMs\":1,\"program\":", "timeoutMs"),
            ("\"program\":", "\"args\":null,\"program\":", "null"),
        ] {
            assert!(
                parse(&VALID.replace(key, replacement))
                    .unwrap_err()
                    .contains(field)
            );
        }
    }

    #[test]
    fn manifest_parses_client_colors_and_rejects_invalid_values() {
        let with_colors = VALID.replace(
            r#""backend":"#,
            r##""window":{"backgroundColor":"#0B0E13","foregroundColor":"#EEF2F6"},"backend":"##,
        );
        let manifest = parse(&with_colors).unwrap();
        assert_eq!(manifest.window.background_color, Some(Color(0x130e0b)));
        assert_eq!(manifest.window.foreground_color, Some(Color(0xf6f2ee)));
        for (field, color) in [
            ("backgroundColor", "#0B0E13"),
            ("foregroundColor", "#EEF2F6"),
        ] {
            for invalid in [
                r##""#123""##,
                r##""#012XYZ""##,
                r#""112233""#,
                "null",
                "123",
            ] {
                let input = with_colors.replace(&format!(r#""{color}""#), invalid);
                assert!(parse(&input).unwrap_err().contains(field));
            }
        }
    }

    #[test]
    fn manifest_rejects_invalid_transport() {
        for url in [
            "http://127.0.0.1/home",
            "http://127.0.0.1:0/home",
            "http://127.0.0.1:65536/home",
            "http://127.0.0.1:80@other/home",
            "http://localhost:80/home",
        ] {
            assert!(parse(&VALID.replace("http://127.0.0.1:80/home?test=1", url)).is_err());
        }
        let attach = VALID.replace(
            r#""program":"./tool.exe""#,
            r#""mode":"attach","readyPath":"/health?ok=1""#,
        );
        assert_eq!(parse(&attach).unwrap().backend.ready_path, "/health?ok=1");
        assert!(parse(&attach.replace("/health?ok=1", "//other/health")).is_err());
        assert!(parse(&attach.replace("/health?ok=1", "/health#frag")).is_err());
        assert!(
            parse(&attach.replace(r#""mode":"attach""#, r#""mode":"attach","args":[]"#)).is_err()
        );
    }
}
