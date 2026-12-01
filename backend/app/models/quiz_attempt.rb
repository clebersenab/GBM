class QuizAttempt < ApplicationRecord
  belongs_to :child_profile
  belongs_to :title

  scope :primeiras, -> { where(numero: 1) }

  # Registra uma tentativa conferindo as respostas com o gabarito do próprio título (o aparelho só manda o que foi escolhido).
  def self.registrar!(profile, title, respostas)
    quiz = Array(title.quiz)
    respostas = Array(respostas).first(quiz.size)
    detalhes = quiz.each_with_index.map do |q, i|
      r = respostas[i]
      r = r.nil? || r.to_s == "" ? nil : r.to_i
      { "tipo" => q["tipo"], "pagina" => q["pagina"], "resposta" => r, "acertou" => !r.nil? && r == q["certa"] }
    end
    transaction do
      profile.lock!
      numero = where(child_profile: profile, title: title).maximum(:numero).to_i + 1
      create!(child_profile: profile, title: title, numero: numero, total: quiz.size,
              acertos: detalhes.count { |d| d["acertou"] }, detalhes: detalhes)
    end
  end

  def view = { slug: title.slug, numero: numero, acertos: acertos, total: total, em: created_at }
end
