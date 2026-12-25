# Quando a tarefa em andamento começou: o admin estima quanto falta (geração ou sincronização das palavras).
class AddTarefaIniciadaEmToNarracoes < ActiveRecord::Migration[8.0]
  def change = add_column(:narracoes, :tarefa_iniciada_em, :datetime)
end
