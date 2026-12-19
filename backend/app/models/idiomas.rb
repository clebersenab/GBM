# Idiomas do GBM. O português é a língua de origem de todo livro; inglês e espanhol são traduções
# feitas a partir da versão aprovada em português.
module Idiomas
  TODOS = %w[pt en es].freeze
  ORIGEM = "pt".freeze
  TRADUZIDOS = (TODOS - [ORIGEM]).freeze
  # Rótulo curto do seletor (barra superior) e nome por extenso.
  ROTULOS = { "pt" => "pt-BR", "en" => "en-US", "es" => "es" }.freeze

  def self.valido?(i) = TODOS.include?(i.to_s)

  # Ajuste "idiomas" { aberto: true } mostra o seletor para todas as famílias (com cadeado para quem não tem o plano).
  # Enquanto fechado, só vê o seletor quem já tem acesso (plano de todos os idiomas ou equipe): é o período de teste.
  def self.aberto? = Ajuste["idiomas"]["aberto"] == true
  # Com { obrigatorio: true }, um livro só é publicado com as traduções em dia.
  def self.obrigatorio? = Ajuste["idiomas"]["obrigatorio"] == true

  # Chave de uma palavra ou expressão para Minhas palavras: minúsculas, sem pontuação nas pontas.
  def self.chave(termo) = termo.to_s.downcase.strip.gsub(/\A[^\p{L}\p{N}]+|[^\p{L}\p{N}]+\z/, "").squeeze(" ")
end
