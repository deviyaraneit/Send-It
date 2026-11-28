-- Seed data: 3 booths, 3 members each (9 members), 5 recipients each (45 recipients), 1 campaign for today (IST)
-- Note: `npm run seed` (scripts/seed.ts) also uploads a real JPEG poster to Supabase Storage.

do $$
declare
  v_booth_1 uuid;
  v_booth_2 uuid;
  v_booth_3 uuid;
  v_member_id uuid;
  v_today date := (now() at time zone 'Asia/Kolkata')::date;
  v_b integer;
  v_m integer;
  v_r integer;
  v_member_names text[] := array[
    'Aarav Sharma', 'Priya Nair', 'Rohan Verma',
    'Sneha Kulkarni', 'Vikram Patel', 'Ananya Iyer',
    'Karthik Reddy', 'Meera Joshi', 'Siddharth Rao'
  ];
  v_recipient_first text[] := array[
    'Ramesh', 'Lakshmi', 'Suresh', 'Kavita', 'Deepak',
    'Sunita', 'Manoj', 'Pooja', 'Rajesh', 'Anita',
    'D''Souza', 'José', 'Neha', 'Arjun', 'Divya'
  ];
  v_idx integer;
  v_r_idx integer;
  v_phone text;
  v_token text;
begin
  -- Skip if already seeded
  if exists (select 1 from public.booths limit 1) then
    raise notice 'Database already has booths; skipping SQL seed.';
    return;
  end if;

  insert into public.booths (name) values ('Booth 101 - Gandhi Nagar') returning id into v_booth_1;
  insert into public.booths (name) values ('Booth 102 - Nehru Chowk') returning id into v_booth_2;
  insert into public.booths (name) values ('Booth 103 - Station Road') returning id into v_booth_3;

  for v_b in 1..3 loop
    for v_m in 1..3 loop
      v_idx := (v_b - 1) * 3 + v_m;
      v_phone := '919810000' || lpad(v_idx::text, 3, '0');
      v_token := replace(replace(replace(encode(gen_random_bytes(21), 'base64'), '+', '-'), '/', '_'), '=', '');

      insert into public.members (booth_id, name, phone, token, active)
      values (
        case v_b when 1 then v_booth_1 when 2 then v_booth_2 else v_booth_3 end,
        v_member_names[v_idx],
        v_phone,
        v_token,
        true
      )
      returning id into v_member_id;

      for v_r in 1..5 loop
        v_r_idx := ((v_idx - 1) * 5 + v_r);
        insert into public.recipients (member_id, name, phone, opted_out)
        values (
          v_member_id,
          v_recipient_first[((v_r_idx - 1) % array_length(v_recipient_first, 1)) + 1] || ' #' || v_r_idx,
          '919820000' || lpad(v_r_idx::text, 3, '0'),
          false
        );
      end loop;
    end loop;
  end loop;

  insert into public.campaigns (date, caption, image_path, image_slug, image_width, image_height, image_mime)
  values (
    v_today,
    'Good morning! Join our neighbourhood town hall this Sunday at 10 AM at the Community Hall. Looking forward to seeing you there!',
    'seed/sample-campaign.jpg',
    'seed-' || to_char(v_today, 'YYYYMMDD'),
    1200,
    1200,
    'image/jpeg'
  )
  on conflict (date) do nothing;
end $$;
