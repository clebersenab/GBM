# Cada vez que a criança termina o quiz de um livro fica uma tentativa.
# A primeira tentativa mede a compreensão (antes de ver o gabarito na tela de resultado);
# as seguintes mostram a volta ao livro para achar as estrelas que faltaram.
class CreateQuizAttempts < ActiveRecord::Migration[8.0]
  def change
    create_table :quiz_attempts do |t|
      t.references :child_profile, null: false, foreign_key: true
      t.references :title, null: false, foreign_key: true
      t.integer :numero, null: false
      t.integer :acertos, null: false
      t.integer :total, null: false
      t.jsonb :detalhes, null: false, default: [] # [{ tipo, pagina, resposta, certa, acertou }]
      t.timestamps
    end
    add_index :quiz_attempts, %i[child_profile_id title_id numero], unique: true
  end
end
