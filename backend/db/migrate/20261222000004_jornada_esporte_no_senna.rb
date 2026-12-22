# Jornada nova: Esporte. A história do Senna passa a ter essa jornada (no título e na versão em andamento, se houver).
class JornadaEsporteNoSenna < ActiveRecord::Migration[8.0]
  class T < ActiveRecord::Base; self.table_name = "titles"; end
  class E < ActiveRecord::Base; self.table_name = "edicoes"; end

  def up
    t = T.find_by(slug: "ayrton-senna") or return
    t.update_columns(caminhos: ((t.caminhos || []) | ["Esporte"]))
    E.where(title_id: t.id, etapa: %w[proposta escrita ilustracao aprovacao]).find_each do |e|
      e.update_columns(caminhos: ((e.caminhos || []) | ["Esporte"]))
    end
  end

  def down; end
end
