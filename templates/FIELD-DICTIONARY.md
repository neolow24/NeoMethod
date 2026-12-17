# NeoMethod AI — словарь полей и инструкция Stage 8

**Область:** математика 5 класса, цели 5.1.2.14–5.1.2.18. Все ID — обезличенные, чувствительные к регистру. Не вводите ФИО. Шаблон содержит учебный каталог и пример параллельных форм и заданий, **не содержит школьных или демонстрационных результатов**, учеников, классов, изданий, часов или планов. Источники и пример форм можно уточнить; актуальная редакция программы и психометрическая эквивалентность не подтверждены экспериментом.

## Как заполнять XLSX
1. Сохраните копию template.xlsx. В Metadata укажите свой dataset_id, title. schema_version=2.0. generator_version — описание способа подготовки; seed обязателен по схеме, при ручной подготовке можно оставить 1 (не означает генерацию). source_kind — imported или synthetic (в любом пользовательском импорте активный статус imported).
2. Editions: добавьте условные идентификаторы и названия. Classes: добавьте классы, язык, период, ожидаемое число учеников или `j:null`, ссылки на две формы. Students: внесите обезличенные ID и класс.
3. Goals/Sources/Forms/Items: проверьте предложенный справочник и задания. По каждой форме и цели нужны слоты 1–5, максимумы и рубрики. Вложенные parts и attempts представлены JSON с префиксом `j:`. Для редактирования сложных вложений предпочтителен JSON. Не меняйте коды целей произвольно.
4. ItemResults: внесите только фактические ответы и оценивание. Для каждой наблюдаемой фазы нужны все 5 заданий цели; полностью отсутствующая фаза допустима. Pairs: внесите агрегаты только для полных пар. Баллы должны совпасть с суммой оценённых заданий. Не реконструируйте ответы из баллов.
5. TeachingHours и ReviewPlan: по одной строке на класс × цель; фактические часы не смешиваются с повторением. Сумма before_hours каждого класса равна settings.repeat_budget. min ≤ before ≤ max; locked — логическое TRUE/FALSE.
6. Diagnostics — производная таблица. Оставьте только заголовки при заполнении; либо внесите строго согласованную проекцию Pairs. Не редактируйте ImportGuide. Заголовки не переименовывайте, дополнительные листы не допускаются.
7. Формулы, ошибки Excel, даты и числовые ID запрещены. ID вводите текстом, сохраняйте нули. Пустую строку в v2 обозначайте `t:`, null — `j:null`. Текст, начинающийся с t: или j:, экранируйте одним t:. Пример: буквальный ID `j:001` → `t:j:001`. Целые числа >15 значащих цифр в v2 хранятся как `j:123...` для предотвращения потери точности Excel. Списки в некоторых столбцах — подсказки, итоговая проверка выполняется программой.
8. Загрузите книгу, изучите сведения об ошибке, затем подтвердите активацию. Не закрывайте страницу до экспорта активного проекта.

## Сущности и связи
| Лист / JSON | Поля | Правило |
|---|---|---|
| Metadata / metadata | dataset_id, schema_version, generator_version, seed, source_kind, title | ровно одна строка |
| Settings / settings | theta_pct, target_mastery_pct, caliper_pp, min_n, min_coverage_pct, donor_margin_pp, repeat_budget, max_transfers | целые; проценты 0–100; настройки прототипа, не нормативы |
| Sources / sources | source_id, title, url, status, note | PK; статус документа не подтверждается импортом |
| Goals / goals | goal_code, grade, label_ru, label_kk, source_id, edition_status | grade=5; ссылка на Sources |
| Editions / editions | edition_id, label | PK; условное издание |
| Classes / classes | class_id, label, grade, language, edition_id, period, expected_students, pre_form_id, post_form_id | FK, язык ru/kk, период непустой, состав ≥ списочного либо null |
| Students / students | student_id, class_id | один класс на ID |
| Forms / forms | form_id, grade, language, phase, family, blueprint_id, version, declared_parallel, comparability_note | pre/post, согласованные структуры, grade=5 |
| Items / items | item_id, form_id, goal_code, slot, max_score, parts | PK; слоты 1–5 на форму и цель; parts JSON |
| ItemResults / item_results | student_id, item_id, score, attempts | составной PK, attempts JSON, балл по рубрике |
| Pairs / diagnoses | student_id, goal_code, pre_score, post_score, max_score | составной PK, сверяется с заданиями |
| TeachingHours / teaching_hours | class_id, goal_code, actual_hours, unit | составной PK; academic_hour |
| ReviewPlan / review_plan | class_id, goal_code, before_hours, min_hours, max_hours, locked | составной PK; целые часы |
Полная спецификация: catalog/dataset.schema.json и docs/DATA_MODEL.md. Встроенный заполненный пример скачивается отдельно в разделе данных.

## CSV
Плоский шаблон — заголовки существующего spreadsheet-safe профиля. В каждой строке __profile=spreadsheet-safe, текст начинается с t: (даже ID, начинающийся с апострофа, t: или =), числа — строгие целые. Для canonical нет префиксов; открывать canonical в Excel небезопасно. CSV не предоставляет состав, структуру заданий, план и источники, поэтому ограниченный просмотр не активирует его.
Полный CSV: распакуйте ZIP экспорта, выберите 13 CSV с исходными именами и provenance.json. Все значения в entity-json-v1 начинаются с j: и содержат JSON; пустая таблица — только заголовок. UTF-8 (BOM допустим), CRLF/LF, разделитель выбирается в UI. 
