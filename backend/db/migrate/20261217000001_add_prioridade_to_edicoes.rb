# Ordem dos cartões dentro de cada coluna do quadro: o que vem primeiro tem prioridade.
class AddPrioridadeToEdicoes < ActiveRecord::Migration[8.0]
  def change
    add_column :edicoes, :prioridade, :integer
  end
end
