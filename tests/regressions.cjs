const assert = require("node:assert/strict");
const { test } = require("node:test");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const ts = require("typescript");
function load(relative, mocks) {
  const filename = path.resolve(__dirname, "..", relative);
  const code = ts.transpileModule(fs.readFileSync(filename, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, jsx: ts.JsxEmit.React, esModuleInterop: true } }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(code, { module, exports: module.exports, require: (name) => {
    if (Object.hasOwn(mocks, name)) return mocks[name];
    throw new Error(`Unexpected import ${name}`);
  }, console: { warn() {}, log() {} }, __DEV__: false, setTimeout, clearTimeout, setInterval, clearInterval, URLSearchParams, process }, { filename });
  return module.exports;
}
function provider(library = {}, downloader = {}) {
  const calls = [];
  const native = { setupPlayer() {}, setCommands() {}, setRepeatMode(mode) { calls.push(mode); } };
  const react = {
    createContext: () => ({ Provider: "Provider" }),
    createElement: (type, props, ...children) => ({ type, props, children }),
    useState: (initial) => [initial, () => {}], useRef: (current) => ({ current }),
    useCallback: (fn) => fn, useMemo: (fn) => fn(), useEffect() {},
  };
  const { AppProvider } = load("providers/app-provider.tsx", {
    react, "react-native": { Platform: { OS: "android", Version: 32 }, PermissionsAndroid: {} },
    "@react-native-async-storage/async-storage": { setItem: async () => {} },
    "@rntp/player": { __esModule: true, default: native, Event: {}, PlaybackState: {}, PlayerCommand: {}, RepeatMode: { One: "one", All: "all", Off: "off" } },
    "@/providers/player-helpers": { buildQueue: () => ({ queueIds: [], index: -1 }) },
    "@/services/local-library": { localLibrary: library },
    "@/services/youtube-search": { searchYoutube: async () => [] },
    "@/services/ytdlp-downloader": { ytdlpDownloader: downloader },
  });
  return { actions: AppProvider({ children: null }).props.value, calls };
}
test("repetição é aplicada ao player nativo em todos os modos", () => {
  const { actions, calls } = provider();
  actions.setRepeatMode("track");
  assert.equal(calls.at(-1), "one");
  actions.setRepeatMode("playlist");
  assert.equal(calls.at(-1), "all");
  actions.setRepeatMode("off");
  assert.equal(calls.at(-1), "off");
});
test("botão percorre desligado, lista, faixa e desligado", () => {
  const { actions, calls } = provider();
  actions.cycleRepeatMode(); assert.equal(calls.at(-1), "all");
  actions.cycleRepeatMode(); assert.equal(calls.at(-1), "one");
  actions.cycleRepeatMode(); assert.equal(calls.at(-1), "off");
});
test("dois pedidos simultâneos criam apenas um download", async () => {
  let starts = 0;
  const { actions } = provider({ getAudioByVideoId: async () => null, beginYoutubeDownload: async () => {}, getAudios: async () => [] }, { start: async () => { starts++; return { jobId: "job-1" }; } });
  const result = { videoId: "abcdefghijk", title: "Teste" };
  await Promise.all([actions.downloadFromYoutube(result), actions.downloadFromYoutube(result)]);
  assert.equal(starts, 1);
});
test("falha ao iniciar download libera nova tentativa", async () => {
  let starts = 0;
  const { actions } = provider({ getAudioByVideoId: async () => null }, { start: async () => { starts++; throw new Error("rede indisponível"); } });
  const result = { videoId: "abcdefghijk", title: "Teste" };
  await assert.rejects(actions.downloadFromYoutube(result));
  await assert.rejects(actions.downloadFromYoutube(result));
  assert.equal(starts, 2);
});
function libraryModule(storage, databaseFactory) {
  return load("services/local-library.ts", {
    "@react-native-async-storage/async-storage": { getItem: async (key) => storage.get(key) || null, setItem: async (key, value) => storage.set(key, value) },
    "expo-file-system/legacy": { documentDirectory: "file:///data/", getInfoAsync: async () => ({ exists: true }) },
    "expo-sqlite": { openDatabaseAsync: databaseFactory },
  }).localLibrary;
}
test("migração com falha preserva possibilidade de tentar após reiniciar", async () => {
  const storage = new Map([["letfy_local_catalog_v1", JSON.stringify({ audios: [{ audioId: "a", title: "A" }], playlists: [] })]]);
  const broken = { execAsync: async () => {}, withTransactionAsync: async () => { throw new Error("disco ocupado"); } };
  await libraryModule(storage, async () => broken).initialize();
  assert.equal(storage.has("letfy_sqlite_migration_v1"), false);
  let writes = 0;
  const healthy = { execAsync: async () => {}, withTransactionAsync: async (fn) => fn(), runAsync: async () => { writes++; } };
  await libraryModule(storage, async () => healthy).initialize();
  assert.equal(writes, 1);
  assert.equal(storage.get("letfy_sqlite_migration_v1"), "done");
});
test("abertura de banco que falha pode ser tentada novamente", async () => {
  let opens = 0;
  const library = libraryModule(new Map(), async () => { if (++opens === 1) throw new Error("I/O"); return { execAsync: async () => {} }; });
  await assert.rejects(library.initialize());
  await library.initialize();
  assert.equal(opens, 2);
});
test("fila respeita ordem da playlist e ignora faixas indisponíveis", () => {
  const { buildQueue } = load("providers/player-helpers.ts", {});
  const audios = [{ audioId: "a", status: "ready" }, { audioId: "b", status: "error" }, { audioId: "c", status: "ready" }];
  const result = buildQueue({ type: "playlist", playlistId: "p" }, audios, [{ playlistId: "p", audioIds: ["c", "b", "a", "missing"] }], "em_ordem", "a");
  assert.deepEqual(Array.from(result.queueIds), ["c", "a"]);
  assert.equal(result.index, 1);
});
