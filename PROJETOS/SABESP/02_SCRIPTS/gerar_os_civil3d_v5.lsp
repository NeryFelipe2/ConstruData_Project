;;; ==========================================================================
;;; gerar_os_civil3d_v5.lsp
;;; Gera Ordens de Serviço no Civil 3D
;;; CORREÇÕES v5: mesmas de extrair (namespace, listp, string safety)
;;; ==========================================================================

(defun psa_atr (ent attr / val)
  (setq val (vl-catch-all-apply 'cdr (list (assoc attr (entget ent)))))
  (if (vl-catch-all-error-p val) "" (if val val ""))
)

(defun os_cria_texto (ponto texto layer cor / ent)
  ;; Cria texto no Civil 3D na camada correta
  (entmake
    (list
      '(0 . "TEXT")
      (cons 8 layer)
      (cons 10 ponto)
      (cons 40 0.5)
      (cons 1 texto)
      (cons 62 cor)
    )
  )
)

(defun os_cria_circulo (centro raio layer cor / )
  (entmake
    (list
      '(0 . "CIRCLE")
      (cons 8 layer)
      (cons 10 centro)
      (cons 40 raio)
      (cons 62 cor)
    )
  )
)

(defun c:GERA_OS ( / ss ent i n_os os_id ponto txt)
  (vl-load-com)
  (command "_.LAYER" "_M" "SABESP_OS" "_C" "3" "SABESP_OS" "")
  (command "_.LAYER" "_M" "SABESP_PV" "_C" "4" "SABESP_PV" "")
  
  (setq ss (ssget "X" '((0 . "INSERT"))))
  (setq i 0 n_os 1)
  
  (if (null ss)
    (alert "Nenhum bloco encontrado no desenho!")
    (progn
      (while (< i (sslength ss))
        (setq ent (ssname ss i))
        (setq i (1+ i))
        (vl-catch-all-apply
          '(lambda ()
            (setq pts (mapcar 'cdr (vl-remove-if-not '(lambda (x) (= (car x) 10)) (entget ent))))
            (if (and (listp pts) pts) ;; CORREÇÃO LISP-2
              (progn
                (setq ponto (car pts))
                (setq os_id (strcat "OS-" (if (< n_os 10) "000" (if (< n_os 100) "00" (if (< n_os 1000) "0" ""))) (itoa n_os)))
                ;; Círculo no PV
                (os_cria_circulo ponto 0.5 "SABESP_PV" 4)
                ;; Texto OS
                (os_cria_texto (list (+ (car ponto) 0.6) (+ (cadr ponto) 0.6) (caddr ponto))
                               os_id "SABESP_OS" 3)
                (setq n_os (1+ n_os))
              )
            )
          )
          nil
        )
      )
      (alert (strcat (itoa (1- n_os)) " ordens de serviço geradas na camada SABESP_OS!"))
    )
  )
  (princ)
)
(princ "\n[SABESP v5] GERA_OS carregado. Digite GERA_OS para executar.")
