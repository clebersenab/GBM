# Dados que o leitor usa para diagramar cada ilustração sem ler os pixels no navegador (o canvas não lê
# imagens de outro domínio):
# - protegida: [x0, x1, y0, y1] em frações da imagem, a área com rostos e ação principal que nunca é cortada;
# - analise: cores dominantes de cada borda (base, topo, esq, dir) e o movimento por faixa (mov_y, mov_x),
#   para o leitor escolher o lado mais calmo quando precisa cortar.
class AddLayoutToStoredImages < ActiveRecord::Migration[8.0]
  def change
    add_column :stored_images, :protegida, :jsonb
    add_column :stored_images, :analise, :jsonb
  end
end
