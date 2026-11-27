const fs = require("fs");
const path = require("path");

const target = path.join(
  __dirname,
  "..",
  "node_modules",
  "@rntp",
  "player",
  "android",
  "src",
  "main",
  "java",
  "com",
  "doublesymmetry",
  "trackplayer",
  "TrackPlayerPlaybackService.kt"
);

function patchTaskRemoval(content) {
  const marker = "override fun onTaskRemoved(rootIntent: Intent?) {";
  const start = content.indexOf(marker);
  if (start < 0) {
    return { changed: false, content };
  }

  const endMarker = "\n\n  override fun onDestroy()";
  const end = content.indexOf(endMarker, start);
  if (end < 0) {
    return { changed: false, content };
  }

  const replacement = `override fun onTaskRemoved(rootIntent: Intent?) {
    // Force-stop playback when user removes the app from recents.
    // This keeps Spotleo behavior aligned with "app fechado = audio encerrado".
    val player = mediaSession?.player
    player?.pause()
    player?.stop()
    stopSelf()
    super.onTaskRemoved(rootIntent)
  }`;

  const before = content.slice(0, start);
  const after = content.slice(end);
  const next = `${before}${replacement}${after}`;
  return { changed: next !== content, content: next };
}

function patchLocalFilePlayback(content) {
  let next = content;
  if (!next.includes("import androidx.media3.datasource.DefaultDataSource")) {
    next = next.replace(
      "import androidx.media3.datasource.DataSpec\nimport androidx.media3.datasource.DefaultHttpDataSource",
      "import androidx.media3.datasource.DataSpec\nimport androidx.media3.datasource.DefaultDataSource\nimport androidx.media3.datasource.DefaultHttpDataSource"
    );
  }

  const oldFactory = `val upstreamFactory: DataSource.Factory = HeaderInjectingDataSourceFactory(
      DefaultHttpDataSource.Factory()
    )`;
  const newFactory = `val httpFactory: DataSource.Factory = HeaderInjectingDataSourceFactory(
      DefaultHttpDataSource.Factory()
    )
    val upstreamFactory: DataSource.Factory = DefaultDataSource.Factory(this, httpFactory)`;
  next = next.replace(oldFactory, newFactory);
  return { changed: next !== content, content: next };
}

function main() {
  if (!fs.existsSync(target)) {
    throw new Error("[patch-rntp] Arquivo nativo ausente. Verifique a versao de @rntp/player.");
  }

  const source = fs.readFileSync(target, "utf8").replace(/\r\n/g, "\n");
  const taskRemoval = patchTaskRemoval(source);
  const localPlayback = patchLocalFilePlayback(taskRemoval.content);
  if (!localPlayback.content.includes("DefaultDataSource.Factory(this, httpFactory)") ||
      !localPlayback.content.includes("player?.stop()\n    stopSelf()")) {
    throw new Error("[patch-rntp] A estrutura da dependencia mudou; os patches precisam de revisao.");
  }
  if (!taskRemoval.changed && !localPlayback.changed) {
    console.log("[patch-rntp] No changes needed.");
    return;
  }

  fs.writeFileSync(target, localPlayback.content, "utf8");
  console.log("[patch-rntp] Applied Android lifecycle/local-file patches.");
}

main();
