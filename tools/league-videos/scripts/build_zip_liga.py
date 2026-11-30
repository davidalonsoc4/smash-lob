#!/usr/bin/env python3
"""Zips de entrega de los vídeos de la Smash & Lob PRO League (subida masiva de /admin/tutorials, manifest.json en la raíz).
Genera dos zips: entregados (01-04, ya publicados) y pendientes (05-12, con fecha propuesta en el campo extra "publicar")."""
import json, os, shutil, zipfile

BASE = "out/listos-para-subir"
LIGA = "Smash & Lob PRO League"  # CONFIRMAR: debe coincidir exactamente con el nombre de la liga en la app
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
        item = {"archivo": f"{dst}.mp4", "titulo": title, "descripcion": desc, "ligas": [LIGA]}
        if pub: item["publicar"] = pub  # campo extra: la app aún no lo lee (la fecha se programa en la edición de cada vídeo)
        vids.append(item)
    json.dump({"destino": "ligas", "quien": "borrador", "rol": "jugador", "videos": vids}, open(f"{out}/manifest.json", "w", encoding="utf-8"), ensure_ascii=False, indent=2)
    zp = out + ".zip"
    if os.path.exists(zp): os.remove(zp)
    with zipfile.ZipFile(zp, "w", zipfile.ZIP_STORED) as z:
        for f in ["manifest.json"] + sorted(x for x in os.listdir(out) if x != "manifest.json"): z.write(f"{out}/{f}", f)
    print(zp, len(os.listdir(out)), "ficheros", os.path.getsize(zp) // 1048576, "MB")

build("videos-liga-pro-entregados", [r for r in V if r[5] is None])
build("videos-liga-pro-pendientes", [r for r in V if r[5] is not None])
