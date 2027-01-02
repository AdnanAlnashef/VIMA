// Local preview only. Never reuse the generated test key for distribution.
import { execFileSync } from "node:child_process";
import { mkdirSync, cpSync, existsSync, readdirSync, mkdtempSync, copyFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

process.chdir(fileURLToPath(new URL(".", import.meta.url)));
const sdk = process.env.ANDROID_HOME || process.env.ANDROID_SDK_ROOT ||
  "C:/Program Files (x86)/Android/android-sdk";
const tools = join(sdk, "build-tools", "37.0.0");
const platform = join(sdk, "platforms", "android-36", "android.jar");
const run = (tool, ...args) => execFileSync(tool, args, { stdio: "inherit" });
const android = (name, ...args) => run(join(tools, name + (process.platform === "win32" ? ".exe" : "")), ...args);
mkdirSync("build", { recursive: true });
const out = mkdtempSync("build/run-");
const unsigned = join(out, "unsigned.apk");
const aligned = join(out, "aligned.apk");
const apk = join(out, "VIMA-preview.apk");
const resources = join(out, "resources.zip");
android("aapt2", "compile", "--dir", "res", "-o", resources);
android("aapt2", "link", "-I", platform, "--manifest", "AndroidManifest.xml",
  "-o", unsigned, resources);
run("javac", "--release", "11", "-classpath", platform, "-d", out, "-encoding", "UTF-8", "PlanAlerts.java", "AlarmOccurrence.java", "AlarmActivity.java", "AlarmRinger.java", "AlertAction.java", "MainActivity.java", "PhotoChooser.java", "CaptureProvider.java");
const classes = readdirSync(out, { recursive: true }).filter(x => x.endsWith(".class")).map(x => join(out, x));
run("java", "-cp", join(tools, "lib/d8.jar"), "com.android.tools.r8.D8",
  "--lib", platform, "--min-api", "26", "--output", out, ...classes);
// Stage assets with jar so Windows build tools cannot store backslashes in ZIP paths.
cpSync("../dist", join(out, "assets"), {recursive: true});
run("jar", "uf", unsigned, "-C", out, "classes.dex", "-C", out, "assets");
android("zipalign", "-f", "4", unsigned, aligned);
const key = ".local/preview.jks";
mkdirSync(".local", { recursive: true });
if (!existsSync(key)) {
  run("keytool", "-genkeypair", "-keystore", key, "-alias", "preview", "-keyalg", "RSA",
    "-validity", "3650", "-dname", "CN=VIMA Local Preview", "-storepass", "android", "-keypass", "android");
}
const sign = (...args) => run("java", "-jar", join(tools, "lib/apksigner.jar"), ...args);
sign("sign", "--ks", key, "--ks-pass", "pass:android", "--out", apk, aligned);
sign("verify", "--verbose", apk);
const entries = execFileSync("jar", ["tf", apk], {encoding: "utf8"}).split(/\r?\n/);
for (const name of readdirSync("../dist", { recursive: true, withFileTypes: true })) {
  if (!name.isFile()) continue;
  const asset = join(name.parentPath, name.name).replaceAll("\\", "/").replace("../dist/", "assets/");
  if (!entries.includes(asset)) throw Error("Missing packaged file " + asset);
}
copyFileSync(apk, "build/VIMA-preview.apk");
console.log("Verified android/build/VIMA-preview.apk");
