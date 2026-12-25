# A marcação das palavras antiga punha a narração em "gerando" e o deploy interrompeu a tarefa no meio:
# a narração aprovada sumia do leitor. Volta para "aprovada" (o áudio não mudou) e limpa a tarefa parada.
class DestravaNarracaoAprovada < ActiveRecord::Migration[8.0]
  class N < ActiveRecord::Base; self.table_name = "narracoes"; end

  def up
    N.where(status: "gerando").where.not(aprovada_em: nil).update_all(status: "aprovada", tarefa: nil)
    N.where(status: "gerando", aprovada_em: nil).where.not(livro_url: nil).update_all(status: "pronta", tarefa: nil)
  end

  def down; end
end
