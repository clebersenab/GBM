# Céu da família: cada noite em que alguém da família leu acende uma estrela. Nada se apaga.
# O ritmo é semanal (meta de noites por semana) e uma semana fraca não tira estrela nenhuma.
class Ceu
  META_SEMANA = 3
  # Constelações de verdade, com a preposição que vai antes do nome ("constelação do Escorpião").
  MARCOS = [[10, "Cruzeiro do Sul", "do"], [25, "Escorpião", "do"], [50, "Órion", "de"],
            [100, "Leão", "do"], [200, "Golfinho", "do"], [365, "Cisne", "do"]].freeze

  def initialize(account) = @account = account

  def to_h
    rows = @account.reading_nights.order(:noite).pluck(:noite, :child_profile_id)
    noites = rows.group_by(&:first).map { |n, rs| { noite: n, perfis: rs.map(&:last).uniq } }
    hoje = ReadingNight.noite_de
    seg = hoje - ((hoje.wday + 6) % 7)
    lidas = noites.map { |x| x[:noite] }.to_set
    total = noites.size
    {
      total: total,
      desde: noites.first&.dig(:noite),
      perfis: @account.child_profiles.order(:created_at).map { |p| { id: p.id, nome: p.name, noites: rows.count { |r| r.last == p.id } } },
      semana: { meta: META_SEMANA, noites: (seg..seg + 6).count { |d| lidas.include?(d) },
                dias: (seg..seg + 6).map { |d| { data: d, lida: lidas.include?(d), hoje: d == hoje, futuro: d > hoje } } },
      marcos: MARCOS.map { |n, nome, de| { n: n, nome: nome, de: de, em: total >= n ? noites[n - 1][:noite] : nil } },
      estrelas: noites.last(400)
    }
  end
end
