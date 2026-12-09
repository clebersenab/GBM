# Regras de acesso a um livro (decididas com o Cleber em nov e dez/2026):
#   ler no app            -> livro inteiro só com acesso pleno (assinatura ativa ou liberação do admin)
#   teste grátis          -> qualquer conta não bloqueada lê as 2 primeiras páginas de cada livro
#                            (sem palavras novas, quiz e fim); para continuar, assinar
#   baixar o PDF          -> com assinatura ativa; o download registra a posse
#   depois de cancelar    -> só baixar de novo os PDFs que já tinha baixado
class AccessPolicy
  def initialize(account, title)
    @account = account
    @title = title
  end

  def active? = @account.full_access?
  def owned? = @account.owns?(@title)

  PAGINAS_GRATIS = 2

  def can_read? = active?
  def can_preview? = @account.access_status != "bloqueado"
  def can_download? = active? || owned?

  def to_h = { can_read: can_read?, can_preview: can_preview?, paginas_gratis: PAGINAS_GRATIS,
               can_download: can_download?, owned: owned?, full_access: active? }
end
