# O deploy interrompe a marcação das palavras que estiver rodando: limpa a tarefa parada (ela é disparada de novo).
class LimpaMarcacaoParada < ActiveRecord::Migration[8.0]
  class N < ActiveRecord::Base; self.table_name = "narracoes"; end
  def up = N.where(tarefa: "alinhar").update_all(tarefa: nil)
  def down; end
end
