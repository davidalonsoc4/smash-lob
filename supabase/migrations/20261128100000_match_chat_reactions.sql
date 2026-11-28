-- Reacciones a los mensajes de los chats de partido (liga) y de amistoso. Las mismas seis del chat de liga (se guardan
-- como clave, el emoji lo pone la app) y como máximo una por persona y mensaje. Solo el servidor lee y escribe, tras
-- comprobar que quien reacciona juega ese partido; los participantes reciben el resumen junto a cada mensaje.
-- Al borrarse un mensaje (limpieza del chat) o una cuenta, sus reacciones se borran con él.

create table public.match_chat_reactions (
  message_id uuid not null references public.match_chat_messages(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  reaction text not null check (reaction in ('thumbs_up', 'heart', 'laugh', 'surprised', 'ball', 'fire')),
  reacted_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.match_chat_reactions enable row level security;
revoke all on public.match_chat_reactions from public, anon, authenticated;
grant all on public.match_chat_reactions to service_role;

create table public.personal_match_chat_reactions (
  message_id uuid not null references public.personal_match_chat_messages(id) on delete cascade,
  user_id uuid not null references public.app_users(id) on delete cascade,
  reaction text not null check (reaction in ('thumbs_up', 'heart', 'laugh', 'surprised', 'ball', 'fire')),
  reacted_at timestamptz not null default now(),
  primary key (message_id, user_id)
);

alter table public.personal_match_chat_reactions enable row level security;
revoke all on public.personal_match_chat_reactions from public, anon, authenticated;
grant all on public.personal_match_chat_reactions to service_role;
