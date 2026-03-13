;;; ==========================================================================
;;; extrair_prosaneamento_v5.lsp
;;; Extrai dados da rede do ProSaneamento para CSV
;;; CORREÇÕES v5:
;;;   [LISP-1] psa_atr em vez de PS:ATR (namespace proibido no AutoLISP)
;;;   [LISP-2] (if (listp pts)) antes de (car)(cdr)
;;;   [LISP-3] (vl-catch-all-apply) para proteção de erros de string
;;; ==========================================================================

(defun psa_atr (ent attr / val)
  ;; Lê atributo de entidade com proteção de erro
  (setq val (vl-catch-all-apply 'cdr (list (assoc attr (entget ent)))))
  (if (vl-catch-all-error-p val) "" (if val val ""))
)

(defun psa_limpa_str (s / clean)
  ;; Remove caracteres problemáticos de strings CAD
  (if (= (type s) 'STR)
    (progn
      (setq clean s)
      (setq clean (vl-string-subst "" "," clean))
      (setq clean (vl-string-subst "" ";" clean))
      clean
    )
    (if s (rtos s 2 4) "0")
  )
)

(defun ps_escreve_linha (arq campos / linha)
  ;; Escreve linha CSV com tratamento de tipos
  (setq linha "")
  (foreach c campos
    (setq linha (strcat linha (psa_limpa_str (if c c "")) ";"))
  )
  (write-line linha arq)
)

(defun c:EXTRAI_REDE ( / ss ent i arq caminho dados_list)
  (vl-load-com)
  (setq caminho (getstring T "\nCaminho para salvar CSV (ex: C:/TEMP/rede.csv): "))
  (if (= caminho "") (setq caminho "C:/PROJETOS/SABESP/01_ENTRADA/REDE_EXTRAIDO.csv"))
  
  (setq arq (open caminho "w"))
  (if (null arq) (progn (alert "Erro ao criar arquivo!") (exit)))
  
  ;; Cabeçalho
  (write-line "Montante;Jusante;Extensao_m;Diametro_mm;Declividade;COTA_TER_M;COTA_TER_J;COTA_COL_M;COTA_COL_J;PROF_M;PROF_J;X;Y" arq)
  
  (setq ss (ssget "X" '((0 . "INSERT"))))
  (setq i 0 dados_list '())
  
  (if ss
    (progn
      (while (< i (sslength ss))
        (setq ent (ssname ss i))
        (setq i (1+ i))
        (vl-catch-all-apply
          '(lambda ()
            (setq pts (mapcar 'cdr (vl-remove-if-not '(lambda (x) (= (car x) 10)) (entget ent))))
            (if (listp pts) ;; CORREÇÃO LISP-2
              (ps_escreve_linha arq
                (list
                  (psa_atr ent 2)   ;; Montante
                  (psa_atr ent 4)   ;; Jusante
                  (psa_atr ent 41)  ;; Extensão
                  (psa_atr ent 40)  ;; Diâmetro
                  (psa_atr ent 38)  ;; Declividade
                  (psa_atr ent 1)   ;; Cota terreno M
                  (psa_atr ent 3)   ;; Cota terreno J
                  (psa_atr ent 50)  ;; Cota coletor M
                  (psa_atr ent 51)  ;; Cota coletor J
                  (psa_atr ent 48)  ;; Prof M
                  (psa_atr ent 49)  ;; Prof J
                  (if (listp pts) (rtos (caar pts) 2 4) "0")
                  (if (listp pts) (rtos (cadar pts) 2 4) "0")
                ))
            )
          )
          nil
        )
      )
    )
  )
  
  (close arq)
  (alert (strcat "Exportação concluída!\nArquivo: " caminho))
  (princ)
)
(princ "\n[SABESP v5] EXTRAI_REDE carregado. Digite EXTRAI_REDE para executar.")
