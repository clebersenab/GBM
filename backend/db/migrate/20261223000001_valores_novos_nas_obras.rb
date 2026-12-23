# Valores novos (Cooperação, Gentileza, Autoconfiança, Autenticidade) nas histórias publicadas em que eles aparecem.
# Acrescenta, sem tirar os que já existem; vale para o título e para a versão em andamento, se houver.
class ValoresNovosNasObras < ActiveRecord::Migration[8.0]
  class T < ActiveRecord::Base; self.table_name = "titles"; end
  class E < ActiveRecord::Base; self.table_name = "edicoes"; end

  NOVOS = {
    "shackleton-e-o-navio-no-gelo" => ["Cooperação"],
    "santos-dumont-e-o-sonho-de-voar" => ["Autoconfiança"],
    "o-diamante-da-gi" => ["Gentileza", "Cooperação"],
    "ayrton-senna" => ["Autoconfiança"],
    "as-baquetas-do-bento" => ["Autoconfiança"],
    "alice-no-pais-das-maravilhas" => ["Autenticidade"],
    "alice-atraves-do-espelho" => ["Autoconfiança"],
  }.freeze

  def up
    NOVOS.each do |slug, valores|
      t = T.find_by(slug: slug) or next
      t.update_columns(valores: ((t.valores || []) | valores))
      E.where(title_id: t.id, etapa: %w[proposta escrita ilustracao aprovacao]).find_each do |e|
        e.update_columns(valores: ((e.valores || []) | valores))
      end
    end
  end

  def down; end
end
