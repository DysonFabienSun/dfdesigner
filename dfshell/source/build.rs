fn main() {
    println!("cargo:rerun-if-changed=app.manifest");
    let manifest = std::path::Path::new(env!("CARGO_MANIFEST_DIR")).join("app.manifest");
    println!("cargo:rustc-link-arg-bin=dfshell=/MANIFEST:EMBED");
    println!(
        "cargo:rustc-link-arg-bin=dfshell=/MANIFESTINPUT:{}",
        manifest.display()
    );
}
