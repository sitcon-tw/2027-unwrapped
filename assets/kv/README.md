# KV 原始素材

這些檔案太大，沒有放進 git 歷史裡（見 `.gitattributes` 與 `.gitignore`）。請從 SITCON 共用雲端下載，放進這個資料夾，並照下表命名。

| 檔名 | 內容 | 來源 |
| --- | --- | --- |
| `kv-main.svg` | 主視覺定案（11/13，約 24 MB） | https://drive.google.com/file/d/1IxM26_YdyR-iIxLh73KogOXAVfhG8qSX/view |
| `kv-logo.svg` | 主視覺 LOGO（11/13，約 6 MB） | https://drive.google.com/file/d/1mje6LsMKEYqNRuWYoj7rjGQOxEc7AA8m/view |
| `kv-avatar-2000.png` | 社群用 2000×2000 頭像（約 14 MB） | https://drive.google.com/file/d/1oeRk0A2cAFF6MtEWg2dswpL1F9K073ES/view |
| `vi-spec-v1.pdf` | 視覺識別系統規範 V1.0（約 22 MB） | https://drive.google.com/file/d/1XKEa8syQcKkcdmxD6g0YjWLaYS1ReMvN/view |

使用方式：

- 程式不能在執行期直接引用這些大檔。需要用到 LOGO 或主視覺時，先另外產出最佳化的衍生檔，放進 `apps/web/src/assets/brand/`，例如 SVGO 處理過的 LOGO、縮圖過的 WebP。
- 素材還沒放進來時，以 `docs/brand/vi-spec.md` 和 `/CONCEPT.jpg` 為視覺依據。
