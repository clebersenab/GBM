# Nova regra: o livro conta como lido ao chegar à última página da história (o que vem depois é opcional).
# Quem já chegou à última página e ficou como "lendo" passa a "lido", com a data da última leitura.
class LidoNaUltimaPagina < ActiveRecord::Migration[8.0]
  def up
    execute <<~SQL
      UPDATE reading_entries
         SET status = 'lido', finished_at = COALESCE(finished_at, updated_at)
       WHERE status = 'lendo' AND pages_total > 0 AND page >= pages_total
    SQL
  end

  def down; end
end
