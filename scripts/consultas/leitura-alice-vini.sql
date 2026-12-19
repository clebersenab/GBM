-- Quando começou cada registro e o histórico de Alice no País das Maravilhas no perfil Vini.
-- Não devolve nomes: o perfil é filtrado pelo nome, mas só datas e números saem.
\echo '== Primeiro registro de cada tipo, no banco todo =='
SELECT 'primeira leitura registrada' AS o_que, MIN(created_at) AS quando FROM reading_entries
UNION ALL SELECT 'primeiro quiz registrado', MIN(created_at) FROM quiz_attempts
UNION ALL SELECT 'primeira noite de leitura', MIN(noite)::timestamp FROM reading_nights;

\echo '== Quizzes de Alice no País das Maravilhas (perfil Vini) =='
SELECT q.numero AS tentativa, q.acertos, q.total, q.created_at AS feito_em
FROM quiz_attempts q JOIN child_profiles c ON c.id = q.child_profile_id JOIN titles t ON t.id = q.title_id
WHERE c.name ILIKE 'vini%' AND t.slug = 'alice-no-pais-das-maravilhas' ORDER BY q.created_at;

\echo '== Registro de leitura atual de Alice (refeito pela migração de 19/12 se created_at = data do 1º quiz) =='
SELECT e.status, e.liked, e.page, e.pages_total, e.started_at, e.finished_at, e.created_at, e.updated_at
FROM reading_entries e JOIN child_profiles c ON c.id = e.child_profile_id JOIN titles t ON t.id = e.title_id
WHERE c.name ILIKE 'vini%' AND t.slug = 'alice-no-pais-das-maravilhas';

\echo '== Outras leituras do perfil Vini, por data =='
SELECT t.slug, e.status, e.started_at, e.finished_at, e.created_at
FROM reading_entries e JOIN child_profiles c ON c.id = e.child_profile_id JOIN titles t ON t.id = e.title_id
WHERE c.name ILIKE 'vini%' ORDER BY e.created_at;

\echo '== Noites de leitura do perfil Vini =='
SELECT n.noite FROM reading_nights n JOIN child_profiles c ON c.id = n.child_profile_id WHERE c.name ILIKE 'vini%' ORDER BY n.noite;
