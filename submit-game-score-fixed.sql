create or replace function public.submit_game_score(
  p_access_code text,
  p_score bigint,
  p_floor bigint,
  p_combo bigint,
  p_run_started_at_ms bigint
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  current_row public."Result"%rowtype;
  updated_row public."Result"%rowtype;
  new_high_score boolean;
  v_redeem_bucket text;
  v_redeem_window timestamptz;
  v_claimed integer;
  v_now_ms bigint;
begin
  if p_access_code is null or btrim(p_access_code) = '' then
    return jsonb_build_object(
      'ok', false,
      'error', 'invalid_access_code'
    );
  end if;

  if p_score is null or p_score < 0 or p_score > 250000 then
    return jsonb_build_object(
      'ok', false,
      'error', 'invalid_score'
    );
  end if;

  if p_floor is null or p_floor < 0 or p_floor > 600 then
    return jsonb_build_object(
      'ok', false,
      'error', 'invalid_floor'
    );
  end if;

  if p_combo is null or p_combo < 0 or p_combo > 300 then
    return jsonb_build_object(
      'ok', false,
      'error', 'invalid_combo'
    );
  end if;

  if p_run_started_at_ms is null or p_run_started_at_ms <= 0 then
    return jsonb_build_object(
      'ok', false,
      'error', 'run_token_required'
    );
  end if;

  v_now_ms := floor(
    extract(epoch from clock_timestamp()) * 1000
  )::bigint;

  if p_run_started_at_ms > v_now_ms
     or p_run_started_at_ms < v_now_ms - (30 * 60 * 1000) then
    return jsonb_build_object(
      'ok', false,
      'error', 'invalid_run_token'
    );
  end if;

  select *
  into current_row
  from public."Result"
  where access_code = upper(btrim(p_access_code))
  for update;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'error', 'invalid_access_code'
    );
  end if;

  /*
   * One-time redemption is global and transactional. The exact millisecond
   * run start is the redemption key; it is the value carried in the signed
   * Edge Function run token.
   */
  v_redeem_bucket :=
    'run-redeem:' || upper(btrim(p_access_code));

  v_redeem_window :=
    to_timestamp(
      p_run_started_at_ms::double precision / 1000.0
    );

  insert into public.rate_limit (
    bucket,
    window_start,
    hits
  )
  values (
    v_redeem_bucket,
    v_redeem_window,
    1
  )
  on conflict (bucket, window_start) do nothing;

  get diagnostics v_claimed = row_count;

  if v_claimed = 0 then
    return jsonb_build_object(
      'ok', false,
      'error', 'run_already_submitted'
    );
  end if;

  new_high_score := p_score > current_row.high_score;

  update public."Result"
  set
    high_score = greatest(high_score, p_score),
    max_floor = greatest(max_floor, p_floor),
    max_combo = greatest(max_combo, p_combo),
    time_of_result = case
      when new_high_score then now()
      else time_of_result
    end
  where id = current_row.id
  returning * into updated_row;

  return jsonb_build_object(
    'ok', true,
    'isNewHighScore', new_high_score,
    'row', to_jsonb(updated_row)
  );
end;
$function$;
