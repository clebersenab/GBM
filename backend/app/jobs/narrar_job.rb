# Gera a narração fora da requisição (a fila do Rails roda dentro do próprio servidor).
# Se o servidor reiniciar no meio, a narração fica "gerando" parada: o admin pode mandar gerar de novo.
class NarrarJob < ApplicationJob
  def perform(narracao_id, tarefa, voz = nil)
    n = Narracao.find(narracao_id)
    tarefa == "audicao" ? Narrador.new(n).audicao! : Narrador.new(n).livro!(voz.presence || n.voz || n.roteiro["voz"])
  end
end
