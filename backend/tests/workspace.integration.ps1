
$ErrorActionPreference = "Stop"

$baseUrl = "http://localhost:3333"

$passed = 0
$failed = 0

$runId = Get-Date -Format "yyyyMMdd-HHmmss"

# =========================================
# FUNÇÕES AUXILIARES
# =========================================

function Invoke-Api {

    param(
        [string]$Method = "GET",
        [string]$Path,
        [hashtable]$Headers = @{},
        $Body = $null
    )

    $params = @{
        Uri = "$baseUrl$Path"
        Method = $Method
        Headers = $Headers
        ErrorAction = "Stop"
    }

    if ($null -ne $Body) {

        $params.ContentType = "application/json"

        $params.Body = $Body |
            ConvertTo-Json -Depth 10
    }

    Invoke-RestMethod @params
}

function Login-User {

    param(
        [string]$Label
    )

    Write-Host ""
    Write-Host "Login: $Label" -ForegroundColor Cyan

    $email = Read-Host "Email"

    $securePassword = Read-Host "Senha" -AsSecureString

    $credential = New-Object `
        System.Management.Automation.PSCredential(
            $email,
            $securePassword
        )

    $password = $credential.GetNetworkCredential().Password

    try {

        $result = Invoke-Api `
            -Method POST `
            -Path "/auth/login" `
            -Body @{
                email = $email
                password = $password
            }

        return $result

    } finally {

        $password = $null
        $credential = $null
        $securePassword = $null
    }
}

function Get-Headers {

    param($Login)

    return @{
        Authorization = "Bearer $($Login.token)"
    }
}

function Assert-True {

    param(
        [bool]$Condition,
        [string]$Message
    )

    if (-not $Condition) {

        throw $Message
    }
}

function Test-Case {

    param(
        [string]$Name,
        [scriptblock]$Action
    )

    try {

        & $Action

        $script:passed++

        Write-Host "[PASSOU] $Name" `
            -ForegroundColor Green

    } catch {

        $script:failed++

        Write-Host "[FALHOU] $Name" `
            -ForegroundColor Red

        Write-Host $_.Exception.Message `
            -ForegroundColor Red
    }
}

function Assert-HttpError {

    param(
        [int]$ExpectedStatus,
        [scriptblock]$Action
    )

    try {

        $null = & $Action

    } catch {

        if ($null -eq $_.Exception.Response) {

            throw
        }

        $actualStatus = [int](
            $_.Exception.Response.StatusCode
        )

        if ($actualStatus -eq $ExpectedStatus) {

            return
        }

        throw "Esperado HTTP $ExpectedStatus, recebido HTTP $actualStatus."
    }

    throw "Esperado HTTP $ExpectedStatus, mas a requisicao foi aceita."
}

# =========================================
# VERIFICAR BACKEND
# =========================================

Write-Host ""
Write-Host "========================================="
Write-Host " OMNIAI - TESTES INTEGRADOS"
Write-Host "========================================="

$health = Invoke-Api -Path "/health"

Assert-True `
    ($health.status -eq "OK") `
    "Backend indisponivel."

Write-Host "Backend conectado." -ForegroundColor Green

# =========================================
# AUTENTICAÇÃO
# =========================================

$adminA = Login-User "Administrador da Empresa A"

$userA = Login-User "Colaborador da Empresa A"

$adminB = Login-User "Administrador da Empresa B"

Assert-True `
    ($adminA.user.role -eq "ADMIN") `
    "O primeiro usuario precisa ser ADMIN."

Assert-True `
    ($userA.user.role -eq "USER") `
    "O segundo usuario precisa ser USER."

Assert-True `
    ($adminB.user.role -eq "ADMIN") `
    "O terceiro usuario precisa ser ADMIN."

Assert-True `
    ($adminA.user.companyId -eq $userA.user.companyId) `
    "Administrador A e colaborador A devem pertencer a mesma empresa."

Assert-True `
    ($adminA.user.companyId -ne $adminB.user.companyId) `
    "Administrador B deve pertencer a outra empresa."

$headersAdminA = Get-Headers $adminA

$headersUserA = Get-Headers $userA

$headersAdminB = Get-Headers $adminB

$userId = $userA.user.id

$foreignUserId = $adminB.user.id

# =========================================
# TESTES DE AVISOS
# =========================================

Write-Host ""
Write-Host "TESTES DE AVISOS" -ForegroundColor Cyan

Test-Case "Criar rascunho" {

    $script:announcement = Invoke-Api `
        -Method POST `
        -Path "/announcements" `
        -Headers $headersAdminA `
        -Body @{
            title = "Teste integrado - $runId"
            content = "Comunicado de teste automatizado."
            priority = "ALTA"
            scope = "ESPECIFICO"
            recipientIds = @($userId)
        }

    Assert-True `
        ($announcement.status -eq "RASCUNHO") `
        "Situacao inicial incorreta."
}

if ($null -eq $announcement) {

    throw "Nao foi possivel criar o aviso de teste."
}

$announcementId = $announcement.id

Test-Case "Rascunho invisivel ao colaborador" {

    Assert-HttpError 404 {

        Invoke-Api `
            -Path "/announcements/me/$announcementId" `
            -Headers $headersUserA
    }
}

Test-Case "Colaborador nao acessa rotas administrativas" {

    Assert-HttpError 403 {

        Invoke-Api `
            -Path "/announcements" `
            -Headers $headersUserA
    }
}

Test-Case "Outra empresa nao acessa o aviso" {

    Assert-HttpError 404 {

        Invoke-Api `
            -Path "/announcements/$announcementId" `
            -Headers $headersAdminB
    }
}

Test-Case "Outra empresa nao publica o aviso" {

    Assert-HttpError 404 {

        Invoke-Api `
            -Method PATCH `
            -Path "/announcements/$announcementId/publish" `
            -Headers $headersAdminB
    }
}

Test-Case "Destinatario de outra empresa rejeitado" {

    Assert-HttpError 400 {

        Invoke-Api `
            -Method POST `
            -Path "/announcements" `
            -Headers $headersAdminA `
            -Body @{
                title = "Teste de isolamento - $runId"
                content = "Este aviso deve ser rejeitado."
                scope = "ESPECIFICO"
                recipientIds = @($foreignUserId)
            }
    }
}

Test-Case "Publicar aviso" {

    $result = Invoke-Api `
        -Method PATCH `
        -Path "/announcements/$announcementId/publish" `
        -Headers $headersAdminA

    Assert-True `
        ($result.totalRecipients -eq 1) `
        "Quantidade de destinatarios incorreta."

    Assert-True `
        ($result.totalNotifications -eq 1) `
        "Quantidade de notificacoes incorreta."
}

Test-Case "Impedir publicacao duplicada" {

    Assert-HttpError 409 {

        Invoke-Api `
            -Method PATCH `
            -Path "/announcements/$announcementId/publish" `
            -Headers $headersAdminA
    }
}

Test-Case "Colaborador recebe aviso publicado" {

    $result = Invoke-Api `
        -Path "/announcements/me/$announcementId" `
        -Headers $headersUserA

    Assert-True `
        ($result.id -eq $announcementId) `
        "Aviso nao recebido."

    Assert-True `
        ($result.isRead -eq $false) `
        "Aviso deveria estar nao lido."
}

Test-Case "Notificacao de aviso gerada" {

    $result = Invoke-Api `
        -Path "/notifications?type=AVISO&limit=100" `
        -Headers $headersUserA

    $script:announcementNotification = @(
        $result.notifications |
        Where-Object {
            $_.entityType -eq "AVISO" -and
            $_.entityId -eq $announcementId
        }
    ) | Select-Object -First 1

    Assert-True `
        ($null -ne $announcementNotification) `
        "Notificacao nao encontrada."
}

Test-Case "Colaborador marca aviso como lido" {

    $null = Invoke-Api `
        -Method PATCH `
        -Path "/announcements/me/$announcementId/read" `
        -Headers $headersUserA

    $result = Invoke-Api `
        -Path "/announcements/me/$announcementId" `
        -Headers $headersUserA

    Assert-True `
        ($result.isRead -eq $true) `
        "Aviso nao marcado como lido."
}

Test-Case "Leitura do aviso atualiza notificacao" {

    Assert-True `
        ($null -ne $announcementNotification) `
        "Notificacao de teste indisponivel."

    $result = Invoke-Api `
        -Path "/notifications/$($announcementNotification.id)" `
        -Headers $headersUserA

    Assert-True `
        ($result.isRead -eq $true) `
        "Notificacao nao sincronizada."
}

Test-Case "Administrador acompanha leitura" {

    $result = Invoke-Api `
        -Path "/announcements/$announcementId" `
        -Headers $headersAdminA

    Assert-True `
        ($result.metrics.readPercentage -eq 100) `
        "Indicador de leitura incorreto."
}

Test-Case "Arquivar aviso" {

    $result = Invoke-Api `
        -Method PATCH `
        -Path "/announcements/$announcementId/archive" `
        -Headers $headersAdminA

    Assert-True `
        ($result.status -eq "ARQUIVADO") `
        "Aviso nao arquivado."
}

Test-Case "Aviso arquivado indisponivel ao colaborador" {

    Assert-HttpError 404 {

        Invoke-Api `
            -Path "/announcements/me/$announcementId" `
            -Headers $headersUserA
    }
}

# =========================================
# TESTES DE ATIVIDADES
# =========================================

Write-Host ""
Write-Host "TESTES DE ATIVIDADES" -ForegroundColor Cyan

Test-Case "Criar atividade com dois responsaveis" {

    $script:activity = Invoke-Api `
        -Method POST `
        -Path "/activities" `
        -Headers $headersAdminA `
        -Body @{
            title = "Atividade integrada - $runId"
            description = "Validacao automatizada."
            category = "Testes"
            priority = "ALTA"
            dueAt = (Get-Date).AddDays(5).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss.fffZ")
            responsibleIds = @(
                $userId,
                $adminA.user.id
            )
        }

    Assert-True `
        ($activity.status -eq "PENDENTE") `
        "Situacao inicial incorreta."

    Assert-True `
        ($activity.metrics.totalResponsibles -eq 2) `
        "Quantidade de responsaveis incorreta."
}

if ($null -eq $activity) {

    throw "Nao foi possivel criar a atividade de teste."
}

$activityId = $activity.id

Test-Case "Colaborador nao cria atividades" {

    Assert-HttpError 403 {

        Invoke-Api `
            -Method POST `
            -Path "/activities" `
            -Headers $headersUserA `
            -Body @{
                title = "Atividade nao autorizada"
                responsibleIds = @($userId)
            }
    }
}

Test-Case "Outra empresa nao consulta atividade" {

    Assert-HttpError 404 {

        Invoke-Api `
            -Path "/activities/$activityId" `
            -Headers $headersAdminB
    }
}

Test-Case "Outra empresa nao cancela atividade" {

    Assert-HttpError 404 {

        Invoke-Api `
            -Method PATCH `
            -Path "/activities/$activityId/cancel" `
            -Headers $headersAdminB
    }
}

Test-Case "Responsavel de outra empresa rejeitado" {

    Assert-HttpError 400 {

        Invoke-Api `
            -Method POST `
            -Path "/activities" `
            -Headers $headersAdminA `
            -Body @{
                title = "Teste de isolamento - $runId"
                responsibleIds = @($foreignUserId)
            }
    }
}

Test-Case "Colaborador recebe atividade" {

    $result = Invoke-Api `
        -Path "/activities/me/$activityId" `
        -Headers $headersUserA

    Assert-True `
        ($result.myStatus -eq "PENDENTE") `
        "Situacao individual incorreta."
}

Test-Case "Impedir conclusao sem iniciar" {

    Assert-HttpError 409 {

        Invoke-Api `
            -Method PATCH `
            -Path "/activities/me/$activityId/status" `
            -Headers $headersUserA `
            -Body @{
                status = "CONCLUIDA"
            }
    }
}

Test-Case "Colaborador inicia atividade" {

    $result = Invoke-Api `
        -Method PATCH `
        -Path "/activities/me/$activityId/status" `
        -Headers $headersUserA `
        -Body @{
            status = "EM_ANDAMENTO"
        }

    Assert-True `
        ($result.myStatus -eq "EM_ANDAMENTO") `
        "Atividade nao iniciada."
}

Test-Case "Colaborador conclui sua participacao" {

    $result = Invoke-Api `
        -Method PATCH `
        -Path "/activities/me/$activityId/status" `
        -Headers $headersUserA `
        -Body @{
            status = "CONCLUIDA"
        }

    Assert-True `
        ($result.myStatus -eq "CONCLUIDA") `
        "Participacao nao concluida."

    Assert-True `
        ($result.status -eq "EM_ANDAMENTO") `
        "Atividade geral concluida prematuramente."
}

Test-Case "Progresso coletivo de 50 por cento" {

    $result = Invoke-Api `
        -Path "/activities/$activityId" `
        -Headers $headersAdminA

    Assert-True `
        ($result.metrics.progressPercentage -eq 50) `
        "Progresso coletivo incorreto."
}

Test-Case "Segundo responsavel inicia atividade" {

    $result = Invoke-Api `
        -Method PATCH `
        -Path "/activities/me/$activityId/status" `
        -Headers $headersAdminA `
        -Body @{
            status = "EM_ANDAMENTO"
        }

    Assert-True `
        ($result.myStatus -eq "EM_ANDAMENTO") `
        "Segundo responsavel nao iniciou."
}

Test-Case "Segundo responsavel conclui atividade" {

    $result = Invoke-Api `
        -Method PATCH `
        -Path "/activities/me/$activityId/status" `
        -Headers $headersAdminA `
        -Body @{
            status = "CONCLUIDA"
        }

    Assert-True `
        ($result.status -eq "CONCLUIDA") `
        "Situacao geral nao atualizada."
}

Test-Case "Progresso coletivo de 100 por cento" {

    $result = Invoke-Api `
        -Path "/activities/$activityId" `
        -Headers $headersAdminA

    Assert-True `
        ($result.metrics.progressPercentage -eq 100) `
        "Progresso final incorreto."
}

Test-Case "Impedir cancelamento de atividade concluida" {

    Assert-HttpError 409 {

        Invoke-Api `
            -Method PATCH `
            -Path "/activities/$activityId/cancel" `
            -Headers $headersAdminA
    }
}

# =========================================
# TESTES DE NOTIFICAÇÕES
# =========================================

Write-Host ""
Write-Host "TESTES DE NOTIFICACOES" -ForegroundColor Cyan

Test-Case "Listar notificacoes do colaborador" {

    $result = Invoke-Api `
        -Path "/notifications?type=ATIVIDADE&limit=100" `
        -Headers $headersUserA

    $script:activityNotification = @(
        $result.notifications |
        Where-Object {
            $_.entityType -eq "ATIVIDADE" -and
            $_.entityId -eq $activityId
        }
    ) | Select-Object -First 1

    Assert-True `
        ($null -ne $activityNotification) `
        "Notificacao de atividade nao encontrada."
}

Test-Case "Criador recebe notificacao de conclusao" {

    $result = Invoke-Api `
        -Path "/notifications?type=ATIVIDADE&limit=100" `
        -Headers $headersAdminA

    $matches = @(
        $result.notifications |
        Where-Object {
            $_.entityId -eq $activityId -and
            $_.entityType -eq "ATIVIDADE" -and
            $_.message -like "Todos os respons*"
        }
    )

    Assert-True `
        ($matches.Count -eq 1) `
        "Notificacao de conclusao ausente ou duplicada."
}

Test-Case "Administrador nao acessa notificacao do colaborador" {

    Assert-True `
        ($null -ne $activityNotification) `
        "Notificacao de teste indisponivel."

    Assert-HttpError 404 {

        Invoke-Api `
            -Path "/notifications/$($activityNotification.id)" `
            -Headers $headersAdminA
    }
}

Test-Case "Outra empresa nao acessa notificacao" {

    Assert-True `
        ($null -ne $activityNotification) `
        "Notificacao de teste indisponivel."

    Assert-HttpError 404 {

        Invoke-Api `
            -Path "/notifications/$($activityNotification.id)" `
            -Headers $headersAdminB
    }
}

Test-Case "Outra empresa nao altera notificacao" {

    Assert-True `
        ($null -ne $activityNotification) `
        "Notificacao de teste indisponivel."

    Assert-HttpError 404 {

        Invoke-Api `
            -Method PATCH `
            -Path "/notifications/$($activityNotification.id)/read" `
            -Headers $headersAdminB
    }
}

Test-Case "Marcar notificacao como lida" {

    Assert-True `
        ($null -ne $activityNotification) `
        "Notificacao de teste indisponivel."

    $result = Invoke-Api `
        -Method PATCH `
        -Path "/notifications/$($activityNotification.id)/read" `
        -Headers $headersUserA

    Assert-True `
        ($result.isRead -eq $true) `
        "Notificacao nao marcada como lida."

    $script:firstReadAt = $result.readAt
}

Test-Case "Preservar primeira data de leitura" {

    Assert-True `
        ($null -ne $firstReadAt) `
        "Primeira leitura indisponivel."

    Start-Sleep -Seconds 2

    $result = Invoke-Api `
        -Method PATCH `
        -Path "/notifications/$($activityNotification.id)/read" `
        -Headers $headersUserA

    Assert-True `
        ($result.readAt -eq $firstReadAt) `
        "Data original de leitura foi alterada."
}

Test-Case "Validar paginacao" {

    $result = Invoke-Api `
        -Path "/notifications?page=1&limit=1" `
        -Headers $headersUserA

    Assert-True `
        ($result.pagination.limit -eq 1) `
        "Limite de paginacao incorreto."

    Assert-True `
        (@($result.notifications).Count -le 1) `
        "Quantidade de registros excedida."
}

Test-Case "Rejeitar filtro invalido" {

    Assert-HttpError 400 {

        Invoke-Api `
            -Path "/notifications?type=INVALIDO" `
            -Headers $headersUserA
    }
}

Test-Case "Rejeitar paginacao invalida" {

    Assert-HttpError 400 {

        Invoke-Api `
            -Path "/notifications?page=0&limit=200" `
            -Headers $headersUserA
    }
}

Write-Host ""
Write-Host "TESTES DE AUTENTICACAO" -ForegroundColor Cyan

Test-Case "Avisos exigem autenticacao" {

    Assert-HttpError 401 {

        Invoke-Api -Path "/announcements/me"
    }
}

Test-Case "Atividades exigem autenticacao" {

    Assert-HttpError 401 {

        Invoke-Api -Path "/activities/me"
    }
}

Test-Case "Notificacoes exigem autenticacao" {

    Assert-HttpError 401 {

        Invoke-Api -Path "/notifications"
    }
}



$total = $passed + $failed

Write-Host ""
Write-Host "========================================="
Write-Host " RESULTADO DOS TESTES"
Write-Host "========================================="

Write-Host "Total: $total"

Write-Host "Aprovados: $passed" `
    -ForegroundColor Green

Write-Host "Reprovados: $failed" `
    -ForegroundColor Red

Write-Host "Identificador: $runId"
Write-Host "Aviso criado: $announcementId"
Write-Host "Atividade criada: $activityId"

if ($failed -gt 0) {

    Write-Host ""
    Write-Host "Existem testes que precisam de correcao." `
        -ForegroundColor Red

    exit 1
}

Write-Host ""
Write-Host "Todos os testes foram aprovados!" `
    -ForegroundColor Green

exit 0
