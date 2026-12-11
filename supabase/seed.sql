-- Sample course so a fresh install has something to click through.
with c as (
  insert into public.courses (title, description, category_id, level, hours, cover_color, published)
  values ('საბიუჯეტო პროცესი: საფუძვლები',
          'როგორ იგეგმება, მტკიცდება და სრულდება სახელმწიფო ბიუჯეტი: კალენდარი, მონაწილეები და ძირითადი დოკუმენტები.',
          1, 'დამწყები', 6, '#1565c0', true)
  returning id
), l as (
  insert into public.lessons (course_id, position, title, kind, body, duration_min)
  select id, 1, 'შესავალი: ბიუჯეტის ციკლი', 'reading'::public.lesson_kind,
         'ბიუჯეტის ციკლი მოიცავს დაგეგმვას, დამტკიცებას, შესრულებას და ანგარიშგებას.', 8 from c
  union all
  select id, 2, 'შემაჯამებელი ქვიზი', 'quiz'::public.lesson_kind, '', 5 from c
  returning id, position
)
insert into public.quiz_questions (lesson_id, position, prompt, options, correct_index)
select id, 1, 'ვინ ამტკიცებს სახელმწიფო ბიუჯეტს?', array['ფინანსთა სამინისტრო','პარლამენტი','მთავრობის კანცელარია'], 1
from l where position = 2;
