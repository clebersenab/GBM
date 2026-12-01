# Estante do futuro e Céu da família.
# - ano de nascimento da criança: diz em que ano cada obra semente poderá ser lida;
# - reencontrado_em: a criança leu ou assistiu ao clássico de verdade, anos depois;
# - noites de leitura: uma por criança e por noite em que ela avançou em um livro. Nunca se apagam.
class EstanteECeu < ActiveRecord::Migration[8.0]
  def up
    add_column :child_profiles, :birth_year, :integer
    add_column :reading_entries, :reencontrado_em, :datetime
    create_table :reading_nights do |t|
      t.references :account, null: false, foreign_key: true
      t.references :child_profile, null: false, foreign_key: true
      t.date :noite, null: false
      t.timestamps
    end
    add_index :reading_nights, %i[child_profile_id noite], unique: true
    add_index :reading_nights, %i[account_id noite]

    # O céu já começa com as noites que a estante registra (início e fim de cada leitura).
    execute <<~SQL
      INSERT INTO reading_nights (account_id, child_profile_id, noite, created_at, updated_at)
      SELECT DISTINCT cp.account_id, re.child_profile_id,
             ((d.quando AT TIME ZONE 'America/Sao_Paulo') - interval '4 hours')::date, now(), now()
      FROM reading_entries re
      JOIN child_profiles cp ON cp.id = re.child_profile_id
      CROSS JOIN LATERAL (VALUES (re.started_at), (re.finished_at)) AS d(quando)
      WHERE d.quando IS NOT NULL
      ON CONFLICT DO NOTHING
    SQL
  end

  def down
    drop_table :reading_nights
    remove_column :reading_entries, :reencontrado_em
    remove_column :child_profiles, :birth_year
  end
end
