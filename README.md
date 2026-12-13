# Emofa LMS

ღია ონლაინ სწავლების პლატფორმა: კურსები, ვიდეო და საკითხავი გაკვეთილები, ქვიზები, XP, დონეები, ბეჯები,
სერტიფიკატები ვერიფიკაციის კოდით, ტრენერის სივრცე მასალების ატვირთვით და კავშირი ტესტირების პლატფორმასთან.

**სტეკი:** Next.js 15 (App Router), Supabase (Auth, Postgres + RLS, Storage, Edge Functions).

## სტრუქტურა

| გზა | რა არის |
|---|---|
| `app/` | გვერდები: კატალოგი, კურსი, გაკვეთილი, პროფილი, ლიდერბორდი, ტრენერის სივრცე, `/verify/[code]` |
| `supabase/migrations/` | ბაზის სქემა, RLS, XP/სერტიფიკატის ლოგიკა (`complete_lesson`, `submit_quiz`) |
| `supabase/migrations/*_testing_integration.sql` | კავშირი ტესტირების პლატფორმასთან (იგივე ბაზა): `start_exam` და ტრიგერი `attempts`-ზე |
| `supabase/seed.sql` | ერთი სანიმუშო კურსი |

ქვიზის სწორი პასუხები ბრაუზერში არ ჩანს: შეფასება ხდება ბაზაში (`submit_quiz`), XP-ს და სერტიფიკატს მხოლოდ სერვერი წერს.

## გაშვება

1. მიგრაციები უკვე გაშვებულია `testing-platform` პროექტში. ახალ გარემოში: `supabase/migrations/*.sql` და `supabase/seed.sql`.
2. `cp .env.example .env.local` და ჩაწერე პროექტის URL და publishable key.
3. `npm install && npm run dev` → http://localhost:3000
4. ტრენერის როლი: `update profiles set role = 'trainer' where email = '...';`
5. Google-ით შესვლა: Supabase → Authentication → Providers → Google.

## Netlify-ზე გაშვება

1. Netlify → Add new site → Import from GitHub → `tarielchu/LMS` (პარამეტრები `netlify.toml`-დან იკითხება).
2. Site configuration → Environment variables: `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`,
   `NEXT_PUBLIC_SITE_URL` (Netlify-ის მისამართი), `NEXT_PUBLIC_TESTING_URL`.
3. Supabase → Authentication → URL Configuration: Site URL = Netlify-ის მისამართი,
   Redirect URLs-ში დაამატე `https://<საიტი>/auth/callback`.

## წვდომის გასწორება (2026-12-13): რიგი მნიშვნელოვანია

1. გაუშვი `20261213000000_secure_access_add.sql` (მხოლოდ ამატებს, ძველი საიტი მუშაობს).
2. გამოაქვეყნე საიტის ახალი ვერსია.
3. გაუშვი `20261213000100_secure_access_lock.sql` (ზედმეტ წვდომას ხსნის).
   თუ ეს ნაბიჯი მეორეზე ადრე შესრულდა, ძველ საიტზე გაკვეთილები აღარ გაიხსნება.

## ტესტირების პლატფორმასთან კავშირი

LMS და ტესტირების პლატფორმა ერთ Supabase პროექტში (`testing-platform`) არიან, ამიტომ კავშირი ბაზაშივე ხდება:

1. ტრენერი ამატებს გაკვეთილს ტიპით „გამოცდა“ და უთითებს ტესტირების სესიის ID-ს.
2. მსმენელი აჭერს „გამოცდის კოდის მიღება“: `start_exam` ქმნის მონაწილეს ამ სესიაში და აბრუნებს კოდს (`LMS-XXXXXXXX`).
3. მსმენელი კოდით შედის ტესტირების პლატფორმაზე (`NEXT_PUBLIC_TESTING_URL`).
4. როცა მცდელობა სრულდება (`attempts.status = 'done'`), ტრიგერი `lms_sync_attempt` წერს შედეგს LMS-ში;
   თუ ქულა გამსვლელია და ხელით შესაფასებელი აღარაფერია, გაკვეთილი სრულდება და გაიცემა XP/სერტიფიკატი.
   ტრიგერი შეცდომისას არ აჩერებს ტესტირების პლატფორმას, მხოლოდ warning-ს წერს.

## შემდეგი ეტაპი

- emofa.ge ERP-ის API: ტრენინგების და ჩარიცხვების სინქრონიზაცია (`courses.erp_training_id`, `profiles.erp_employee_id` უკვე არსებობს).
- PDF სერტიფიკატი, ელ. ფოსტის შეხსენებები, ვებინარები.

- https://emofa-lms.netlify.app
