# Ranking dos mais lidos, no estilo das paradas do Spotify.
# Posição = leituras terminadas nos 30 dias até a data de referência, ou desde o início (janela nil),
# só famílias, todos os idiomas. Movimento = comparado com a posição de ontem (o mesmo período, um dia antes).
# Empate: mais "gostei", depois o título. Livros publicados sem leitura no período ficam no fim, sem posição.
class Ranking
  JANELA = 30

  # ate: fim do dia de referência (hoje, ou o último dia de um mês passado).
  def initialize(ate, janela: JANELA)
    @ate = ate
    @janela = janela
  end

  def itens
    hoje = posicoes(@ate)
    ontem = posicoes(@ate - 1.day).to_h { |p| [p[:id], p[:posicao]] }
    titulos = Title.where(id: Title.published.select(:id)).or(Title.where(id: hoje.map { |p| p[:id] })).pluck(:id, :title, :slug).to_h { |id, t, s| [id, [t, s]] }
    lista = hoje.map do |p|
      antes = ontem[p[:id]]
      p.merge(titulo: titulos.dig(p[:id], 0), slug: titulos.dig(p[:id], 1), anterior: antes,
              variacao: antes && antes - p[:posicao], novo: antes.nil?)
    end
    sem = (titulos.keys - hoje.map { |p| p[:id] }).map { |id| { id: id, titulo: titulos[id][0], slug: titulos[id][1], posicao: nil, leituras: 0, gostou: 0 } }
    lista + sem.sort_by { |x| x[:titulo].to_s }
  end

  def periodo = { de: @janela && (@ate - (@janela - 1).days).to_date, ate: @ate.to_date, tudo: @janela.nil? }

  private

  def posicoes(ate)
    r = @janela ? (ate - (@janela - 1).days).beginning_of_day..ate : ..ate
    base = ReadingEntry.where(status: "lido", finished_at: r)
                       .where(child_profile_id: ChildProfile.where(account_id: Account.pais.select(:id)).select(:id))
    leituras = base.group(:title_id).count
    gostou = base.where(liked: true).group(:title_id).count
    nomes = Title.where(id: leituras.keys).pluck(:id, :title).to_h
    leituras.keys.sort_by { |id| [-leituras[id], -gostou[id].to_i, nomes[id].to_s] }
            .each_with_index.map { |id, i| { id: id, posicao: i + 1, leituras: leituras[id], gostou: gostou[id].to_i } }
  end
end
