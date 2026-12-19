# Bundled text fonts

Downloaded 2026-12-18 from the official [Google Fonts repository](https://github.com/google/fonts). Binaries are unmodified; each directory contains the original SIL Open Font License in `license.txt`. The files are packaged into web offline assets and the Android APK. No font is fetched from an external service at runtime.

| Family | Category | Variable weight range | Italic |
| --- | --- | --- | --- |
| [Inter](https://github.com/google/fonts/tree/main/ofl/inter) | Sans Serif | 100–900 | Dedicated file |
| [Lora](https://github.com/google/fonts/tree/main/ofl/lora) | Serif | 400–700 | Dedicated file |
| [Playfair Display](https://github.com/google/fonts/tree/main/ofl/playfairdisplay) | Display | 400–900 | Dedicated file |
| [Caveat](https://github.com/google/fonts/tree/main/ofl/caveat) | Handwriting | 400–700 | Synthesized by Canvas; disclosed in the font panel |
| [Roboto Mono](https://github.com/google/fonts/tree/main/ofl/robotomono) | Monospace | 100–700 | Dedicated file |

The Unicode cmap in every binary is checked by `tests/fonts.test.js` for English letters, the entire Russian alphabet (including Ё/ё), and Çç Ğğ Iı İi Öö Şş Üü. Bold uses the bundled variable weight axis. Font loading is awaited separately in the document and the export Worker.
