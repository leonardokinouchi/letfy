import { NativeModule, requireNativeModule } from "expo";
import { NativeDownloadJob } from "./LetfyDownloader.types";

declare class LetfyDownloaderNativeModule extends NativeModule {
  startDownload(videoId: string, title: string): Promise<NativeDownloadJob>;
  getDownload(jobId: string): Promise<NativeDownloadJob>;
  cancelDownload(jobId: string): Promise<void>;
}

export default requireNativeModule<LetfyDownloaderNativeModule>("LetfyDownloader");
