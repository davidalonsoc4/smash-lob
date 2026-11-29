Countdown samples: 3, 2, 1 in English and Spanish, synthesized locally using Windows SAPI (Zira/Helena), trimmed and peak-normalized to PCM16 mono WAV. Each file is shorter than 0.5 seconds. They are used for English, for the "device voice" choice and whenever a recorded countdown clip is not available. If a sample cannot load, the app plays a short tone.

## Recorded Spanish voices

`voices/<voice>/<clip>.mp3`: 129 clips per voice (64 kbit/s mono, peak 0.84), generated with ElevenLabs (model `eleven_v4`) and shipped as static files. No runtime TTS service, key or dependency.

| Voice | ElevenLabs voice ID |
| --- | --- |
| `theo` (default) | `NhUo7cJi70nyU8yfCimA` |
| `mateo` | `gpMzl7dbkfC9dIxAqQZT` |
| `olivia` | `3nShTcrliYQyNpVzUwha` |
| `marta` | `F0l0zg5A8H7I6s7HBQb9` |

| Clip | Text |
| --- | --- |
| `preparacion` | Dos minutos de preparación. |
| `quedan-dos` | Quedan dos minutos. |
| `avisos-activados` | Avisos sonoros activados. |
| `prueba` | Prueba de sonido. |
| `tres`, `dos`, `uno` | Tres. / Dos. / Uno. |
| `fin-ronda` | Fin de ronda. Termina el punto en juego. |
| `fin-torneo` | Tiempo de torneo finalizado. Termina el punto en juego. |
| `ronda-1` … `ronda-30` | Comienza la ronda *uno*. |
| `cambio-1` … `cambio-30` | Cambio: *un minuto*. |
| `descanso-1` … `descanso-30` | Descanso y cambio: *un minuto*. |
| `calentamiento-1` … `calentamiento-30` | Calentamiento: *un minuto*. |

Numbers were written out in words. Each series was generated as one request with `[pause]` between phrases and then cut at the pauses.

`src/lib/rapidVoiceClips.ts` maps each announcement to these clips. An announcement with any part outside the set (for example a number above 30), or a clip that cannot be loaded, is spoken by the device voice. English and Basque always use the device voice. Bilingual countdown uses the English samples once.

Live announcements still require the screen to be visible.
