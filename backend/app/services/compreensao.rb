# Resumo de compreensão de um perfil, para o card do pai.
# Só a primeira tentativa de cada livro conta para medir: na tela de resultado a criança vê as respostas certas,
# então as tentativas seguintes viram "releitura" (voltaram ao livro e acenderam mais estrelas).
# Duas leituras: o histórico completo (todos os livros) e os últimos livros, comparados com tudo o que veio antes.
class Compreensao
  TIPOS = Title::TIPOS_QUIZ
  JANELA = 5 # livros do retrato recente, comparados com todos os anteriores
  SERIE = 30 # livros mostrados no gráfico de evolução

  def initialize(profile, base)
    @profile = profile
    @base = base
  end

  def to_h
    todas = @profile.tentativas.includes(:title).order(:created_at).to_a # no idioma em que a criança está lendo
    primeiras = todas.select { |a| a.numero == 1 }.reverse # mais recente primeiro
    melhores = todas.group_by(&:title_id).transform_values { |as| as.map(&:acertos).max }
    recentes = primeiras.first(JANELA)
    anteriores = primeiras.drop(JANELA)
    melhores_taxa = primeiras.sum { |a| melhores[a.title_id] }
    {
      livros_com_quiz: primeiras.size,
      janela: JANELA,
      historico: taxa(primeiras),
      depois_de_reler: primeiras.empty? ? nil : { acertos: melhores_taxa, total: primeiras.sum(&:total) },
      recentes: taxa(recentes),
      anteriores: taxa(anteriores),
      por_tipo: TIPOS.to_h { |t| [t, por_tipo(recentes, t)] },
      por_tipo_historico: TIPOS.to_h { |t| [t, por_tipo(primeiras, t)] },
      serie: primeiras.first(SERIE).reverse.map { |a| { titulo: a.title.title, acertos: a.acertos, total: a.total, melhor: melhores[a.title_id] } },
      releituras: primeiras.count { |a| melhores[a.title_id] > a.acertos },
      livros: recentes.map { |a| livro(a, melhores[a.title_id]) }
    }
  end

  private

  def taxa(as)
    total = as.sum(&:total)
    total.zero? ? nil : { acertos: as.sum(&:acertos), total: total }
  end

  def por_tipo(as, tipo)
    ds = as.flat_map { |a| a.detalhes.select { |d| d["tipo"] == tipo } }
    ds.empty? ? nil : { acertos: ds.count { |d| d["acertou"] }, total: ds.size }
  end

  def livro(a, melhor)
    erro = a.detalhes.find { |d| !d["acertou"] && d["pagina"] }
    { slug: a.title.slug, titulo: a.title.title, capa: a.title.capa_url(@base), em: a.created_at,
      acertos: a.acertos, total: a.total, melhor: melhor,
      reler: erro && { pagina: erro["pagina"], tipo: erro["tipo"] } }
  end
end
