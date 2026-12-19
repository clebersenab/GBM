# Refaz o registro de leitura das obras cujo quiz foi feito mas cuja leitura sumiu da estante.
# Causa: na janela do livro, tocar de novo em "Lido" (já marcado) apagava a obra da estante, com datas e
# avaliação; o quiz, gravado em outra tabela, ficava. O quiz só aparece no fim do livro, então a obra foi lida.
# A avaliação apagada não tem como voltar.
class RefazLeiturasApagadas < ActiveRecord::Migration[8.0]
  def up
    execute <<~SQL
      INSERT INTO reading_entries (child_profile_id, title_id, status, started_at, finished_at, quiz_score, quiz_total, created_at, updated_at)
      SELECT q.child_profile_id, q.title_id, 'lido', MIN(q.created_at), MIN(q.created_at),
             (ARRAY_AGG(q.acertos ORDER BY q.numero))[1], (ARRAY_AGG(q.total ORDER BY q.numero))[1], MIN(q.created_at), MAX(q.created_at)
      FROM quiz_attempts q
      WHERE NOT EXISTS (SELECT 1 FROM reading_entries e WHERE e.child_profile_id = q.child_profile_id AND e.title_id = q.title_id)
      GROUP BY q.child_profile_id, q.title_id
    SQL
  end

  def down; end
end
