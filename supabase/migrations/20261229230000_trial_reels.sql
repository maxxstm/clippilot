-- Instagram-Testreels (D-102): am Beitrag festhalten, damit auch geplante Beiträge als Testreel rausgehen.
alter table public.posts
  add column trial boolean not null default false;
