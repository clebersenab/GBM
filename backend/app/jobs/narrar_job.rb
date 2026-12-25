# Gera a narração fora da requisição (a fila do Rails roda dentro do próprio servidor).
# Se o servidor reiniciar no meio, a narração fica "gerando" parada: o admin pode mandar gerar de novo.
class NarrarJob < ApplicationJob
  def perform(narracao_id, tarefa, voz = nil)
    n = Narracao.find(narracao_id)
    case tarefa
    when "audicao" then Narrador.new(n).audicao!
    when "alinhar" then Narrador.new(n).alinhar!
    else Narrador.new(n).livro!(voz.presence || n.voz || n.roteiro["voz"])
    end
  end
end
