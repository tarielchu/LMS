# Emofa LMS

ღია ონლაინ სწავლების პლატფორმა: კურსები, ვიდეო და საკითხავი გაკვეთილები, ქვიზები, XP, დონეები, ბეჯები,
სერტიფიკატები ვერიფიკაციის კოდით, ტრენერის სივრცე მასალების ატვირთვით და კავშირი ტესტირების პლატფორმასთან.

**სტეკი:** Next.js 15 (App Router), Supabase (Auth, Postgres + RLS, Storage, Edge Functions).

## სტრუქტურა

| გზა | რა არის |
|---|---|
| `app/` | გვერდები: კატალოგი, კურსი, გაკვეთილი, პროფილი, ლიდერბორდი, ტრენერის სივრცე, `/verify/[code]` |
| `supabase/migrations/` | ბაზის სქემა, RLS, XP/სერტიფიკატის ლოგიკა (`complete_lesson`, `submit_quiz`) |
| `supabase/functions/exam-link` | ქმნის მონაწილეს ტესტირების პლატფორმაზე და აბრუნებს გამოცდის ბმულს |
| `supabase/functions/exam-webhook` | იღებს გამოცდის შედეგს და ასრულებს გაკვეთილს LMS-ში |
| `supabase/seed.sql` | ერთი სანიმუშო კურსი |

ქვიზის სწორი პასუხები ბრაუზერში არ ჩანს: შეფასება ხდება ბაზაში (`submit_quiz`), XP-ს და სერტიფიკატს მხოლოდ სერვერი წერს.

## გაშვება

1. Supabase-ში შექმენი პროექტი, გაუშვი `supabase/migrations/*.sql` და `supabase/seed.sql`
   (ან `supabase link` + `supabase db push`).
2. `cp .env.example .env.local` და ჩაწერე პროექტის URL და publishable key.
3. `npm install && npm run dev` → http://localhost:3000
4. ტრენერის როლი: `update profiles set role = 'trainer' where email = '...';`
5. Google-ით შესვლა: Supabase → Authentication → Providers → Google.

## ტესტირების პლატფორმასთან კავშირი

1. Edge Function-ების secrets: `TESTING_SUPABASE_URL`, `TESTING_SERVICE_ROLE_KEY`, `TESTING_APP_URL`, `EXAM_WEBHOOK_SECRET`.
2. `supabase functions deploy exam-link exam-webhook`
3. ტესტირების პროექტში: Database Webhook ცხრილზე `attempts` (UPDATE) →
   `https://<lms>.supabase.co/functions/v1/exam-webhook`, header `x-webhook-secret`.
4. ტრენერი ამატებს გაკვეთილს ტიპით „გამოცდა“ და უთითებს ტესტირების სესიის ID-ს.

## შემდეგი ეტაპი

- emofa.ge ERP-ის API: ტრენინგების და ჩარიცხვების სინქრონიზაცია (`courses.erp_training_id`, `profiles.erp_employee_id` უკვე არსებობს).
- PDF სერტიფიკატი, ელ. ფოსტის შეხსენებები, ვებინარები.
