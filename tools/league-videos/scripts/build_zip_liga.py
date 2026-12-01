#!/usr/bin/env python3
"""Zip de entrega de los vídeos de la Smash & Lob PRO League (subida masiva de /admin/tutorials, manifest.json en la raíz).
Todos en borrador, sin liga ni fecha. OJO: destino "ligas" en el manifest bloquea la subida (sin liga no deja subir) y además crea el vídeo visible
para los miembros; por eso se sube como "generico"+"borrador" y luego se edita cada vídeo (quién lo ve = ligas + liga + programar publicación).
El calendario propuesto está en SERIE.md."""
import json, os, shutil, zipfile  # límites de la app: mp4 50 MB, miniatura 5 MB, 100 ficheros por zip, manifest 256 KB

BASE = "out/listos-para-subir"
# (nº de entrega, fichero producido, nombre de entrega, título, descripción, publicación propuesta o None)
V = [
 (1, "01-bienvenida", "01_bienvenida", "Bienvenida a la Smash & Lob PRO League", "Cómo funciona la liga: formato y qué te espera hasta el inicio.", None),
 (2, "02-presentacion-app", "02_presentacion-de-la-app", "Conoce la app", "Un paseo por la app con datos de ejemplo: partidos, clasificación y chats.", None),
 (3, "03-chat-liga", "03_chat-de-la-liga", "El chat de la liga", "Activa las notificaciones y entérate por el chat de la app de todas las novedades de la liga.", None),
 (4, "04-inscripcion", "04_para-que-sirve-la-inscripcion", "Para qué sirve la inscripción", "En qué se usa la inscripción: pistas, bolas, premio y devolución, con cuentas claras.", None),
 (5, "04b-confirmacion-reserva", "05_reserva-confirmada", "Reserva confirmada", "Ya tenemos pista para la jornada de apertura del domingo 20 de diciembre. Ve reservando ese día.", "2026-12-01T19:30:00+01:00"),
 (6, "05-perfil-disponibilidad", "06_perfil-y-disponibilidad", "Tu perfil y tu disponibilidad", "Completa tu perfil e indica cuándo puedes jugar para que organizar los partidos sea más fácil.", "2026-12-03T19:30:00+01:00"),
 (7, "06-organiza-partido", "07_organiza-tu-proximo-partido", "Organiza tu próximo partido", "Horarios recomendados, chat de la jornada, programar el partido y recordatorios.", "2026-12-07T19:30:00+01:00"),
 (8, "07-dia-de-partido", "08_dia-de-partido", "Día de partido", "Qué hacer el día de tu partido: cómo llegar, la moneda del saque, registrar el resultado y ver la clasificación.", "2026-12-09T19:30:00+01:00"),
 (9, "08-subir-resultado", "09_subir-un-resultado", "Subir un resultado", "Cómo registrar el resultado de tu partido.", "2026-12-11T19:30:00+01:00"),
 (10, "09-cuenta-atras-desbloqueo", "10_cuenta-atras-y-desbloqueo", "Cuenta atrás: se desbloquea la liga", "Falta una semana: cómo funciona la cuenta atrás y qué se desbloquea el 20 de diciembre.", "2026-12-13T19:30:00+01:00"),
 (11, "10-clasificacion-mvp", "11_clasificacion-desempate-y-mvp", "Clasificación, desempate y MVP", "Cómo se ordena la clasificación, qué pasa si hay empate y cómo se elige el MVP.", "2026-12-15T19:30:00+01:00"),
 (12, "11-partidos-normales", "12_partidos-normales", "Partidos normales (amistosos)", "Cómo crear y gestionar partidos fuera de la liga.", "2026-12-16T19:30:00+01:00"),
]

def build(name, rows):
    out = f"out/{name}"; shutil.rmtree(out, ignore_errors=True); os.makedirs(out)
    vids = []
    for _, src, dst, title, desc, pub in rows:
        shutil.copy(f"{BASE}/{src}.mp4", f"{out}/{dst}.mp4"); shutil.copy(f"{BASE}/{src}.jpg", f"{out}/{dst}.jpg")
        vids.append({"archivo": f"{dst}.mp4", "titulo": title, "descripcion": desc, "quien": "borrador"})
    json.dump({"destino": "generico", "quien": "borrador", "rol": "jugador", "videos": vids}, open(f"{out}/manifest.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    zp = out + ".zip"
    if os.path.exists(zp): os.remove(zp)
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_STORED) as z:
        for f in ["manifest.json"] + sorted(x for x in os.listdir(out) if x != "manifest.json"): z.write(f"{out}/{f}", f)
    print(zp, len(os.listdir(out)), "ficheros", os.path.getsize(zp) // 1048576, "MB")

import sys
if len(sys.argv) == 2:  # p. ej.: build_zip_liga.py 5,10 -> solo esos números de entrega
    nums = [int(x) for x in sys.argv[1].split(",")]
    build("videos-liga-pro-" + "-".join(f"{n:02d}" for n in nums), [r for r in V if r[0] in nums])
elif len(sys.argv) == 3:  # p. ej.: build_zip_liga.py 4 12 -> solo del 04 al 12
    a, b = int(sys.argv[1]), int(sys.argv[2])
    build(f"videos-liga-pro-{a:02d}-{b:02d}", [r for r in V if a <= r[0] <= b])
else:
    build("videos-liga-pro", V)
