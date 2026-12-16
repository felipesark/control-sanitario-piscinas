-- Ejecutar UNA vez en Supabase SQL Editor (proyecto en produccion).
-- Cierra el acceso publico: cada usuario solo ve sus instalaciones, registros y visitas.

alter table instalaciones add column if not exists user_id uuid references auth.users(id);

-- Asignar dueno a instalaciones existentes a partir del perfil que las enlazo.
update instalaciones i
set user_id = p.id
from profiles p
where i.user_id is null and p.instalacion_id = i.id;

drop policy if exists "Acceso publico instalaciones" on instalaciones;
drop policy if exists "Acceso publico registros" on registros;
drop policy if exists "Acceso publico visitas" on visitas;
drop policy if exists "instalaciones propias" on instalaciones;
drop policy if exists "registros propios" on registros;
drop policy if exists "visitas propias" on visitas;

create policy "instalaciones propias" on instalaciones for all
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "registros propios" on registros for all
  using (exists (select 1 from instalaciones i where i.id = registros.instalacion_id and i.user_id = auth.uid()))
  with check (exists (select 1 from instalaciones i where i.id = registros.instalacion_id and i.user_id = auth.uid()));

create policy "visitas propias" on visitas for all
  using (exists (select 1 from instalaciones i where i.id = visitas.instalacion_id and i.user_id = auth.uid()))
  with check (exists (select 1 from instalaciones i where i.id = visitas.instalacion_id and i.user_id = auth.uid()));

-- Revisar despues: instalaciones sin dueno quedan inaccesibles hasta asignarlo a mano.
-- select id, updated_at from instalaciones where user_id is null;
