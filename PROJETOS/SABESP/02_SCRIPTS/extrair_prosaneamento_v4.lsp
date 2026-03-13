;;; ==============================================================
;;; extrair_prosaneamento.lsp  v4.0
;;; CORRECOES:
;;;   v3 → v4:
;;;   [LISP-1] "no function definition: PS:ATR"
;;;            Causa: AutoLISP nao aceita ':' em nome de funcao (defun).
;;;            Correcao: renomeado para psa_atr (sem dois-pontos).
;;;   [LISP-2] "bad argument type: consp T"
;;;            Causa: (car) aplicado a valor nao-lista (T = atom).
;;;            Correcao: (if (listp pt)) antes de (car pt).
;;;
;;; USO: APPLOAD → extrair_prosaneamento.lsp → EXTRAI_REDE
;;; Salve como ANSI (cp1252) no Civil 3D.
;;; ==============================================================

(defun c:EXTRAI_REDE (/ ss ent edata tipo n arq nome-arq sep
                        pv-m pv-j ext dn decl
                        ctm ctj ccm ccj pm pj xm ym pt)
  (setq sep ";")
  (setq nome-arq
    (getfiled "Salvar CSV ProSaneamento"
              "C:\\PROJETOS\\SABESP\\01_ENTRADA\\" "csv" 1))
  (if (not nome-arq) (progn (alert "Cancelado.") (exit)))
  (setq arq (open nome-arq "w"))
  (write-line
    (strcat "Montante;Jusante;Extensao_m;Diametro_mm;Declividade;"
            "Cota_Ter_Montante;Cota_Ter_Jusante;"
            "Cota_Col_Montante;Cota_Col_Jusante;"
            "PROF_M;PROF_J;X;Y;RUA") arq)

  (prompt "\nSelecione trechos (ENTER=todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" (list (cons 0 "INSERT,LWPOLYLINE,LINE")))))
  (if (not ss) (progn (close arq) (alert "Nenhuma entidade.") (exit)))

  (setq n 0)
  (repeat (sslength ss)
    (setq ent   (ssname ss n)
          edata (entget ent)
          tipo  (cdr (assoc 0 edata))
          pv-m  "" pv-j "" ext "0" dn "200" decl "0.005"
          ctm   "0" ctj "0" ccm "0" ccj "0"
          pm    "1.000" pj "1.000" xm 0.0 ym 0.0)

    (cond
      ((= tipo "INSERT")
       ;; psa_atr: sem namespace (correcao [LISP-1])
       (setq pv-m (or (psa_atr ent "MONTANTE") (psa_atr ent "PV_MONT") ""))
       (setq pv-j (or (psa_atr ent "JUSANTE")  (psa_atr ent "PV_JUS")  ""))
       (setq ext  (or (psa_atr ent "EXTENSAO") (psa_atr ent "COMP")    "0"))
       (setq dn   (or (psa_atr ent "DIAMETRO") (psa_atr ent "DN")      "200"))
       (setq decl (or (psa_atr ent "DECLIV")   (psa_atr ent "I")       "0.005"))
       (setq ctm  (or (psa_atr ent "COTATERRM") "0"))
       (setq ctj  (or (psa_atr ent "COTATERRJ") "0"))
       (setq ccm  (or (psa_atr ent "COTACOLM")  "0"))
       (setq ccj  (or (psa_atr ent "COTACOLJ")  "0"))
       (setq pm   (or (psa_atr ent "PROFM")     "1.000"))
       (setq pj   (or (psa_atr ent "PROFJ")     "1.000"))
       ;; Correcao [LISP-2]: verificar (listp pt) antes de (car)
       (setq pt (cdr (assoc 10 edata)))
       (if (and pt (listp pt))
         (setq xm (car pt) ym (cadr pt))
         (setq xm 0.0 ym 0.0))
      )
      ((or (= tipo "LWPOLYLINE") (= tipo "LINE"))
       (setq pv-m (or (cdr (assoc 8 edata)) "LAYER"))
       (setq pv-j "")
       (setq dn   "200")
       (setq decl "0.005")
       (setq ext  (rtos (psa_comp ent) 2 3))
       ;; Correcao [LISP-2]: verificar (listp pt)
       (setq pt (psa_pt0 ent))
       (if (and pt (listp pt))
         (setq xm (car pt) ym (cadr pt))
         (setq xm 0.0 ym 0.0))
      )
    )

    (if (and pv-m (not (= (vl-string-trim " " pv-m) "")))
      (write-line
        (strcat pv-m sep pv-j sep ext sep dn sep decl sep
                ctm sep ctj sep ccm sep ccj sep pm sep pj sep
                (rtos xm 2 3) sep (rtos ym 2 3) sep "") arq))
    (setq n (1+ n))
  )
  (close arq)
  (alert (strcat (itoa n) " trechos exportados!\n" nome-arq))
  (princ)
)

;;; psa_atr — sem namespace (correcao [LISP-1])
;;; Busca atributo de bloco pelo nome da tag
(defun psa_atr (bloco tag / e d r)
  (setq r nil e (entnext bloco))
  (while (and e (not (= (cdr (assoc 0 (entget e))) "SEQEND")))
    (setq d (entget e))
    (if (and (= (cdr (assoc 0 d)) "ATTRIB")
             (= (strcase (cdr (assoc 2 d))) (strcase tag)))
      (progn (setq r (cdr (assoc 1 d))) (setq e nil))
      (setq e (entnext e))))
  r)

;;; psa_s — converte para string seguro
(defun psa_s (v) (if v (vl-string-trim " " (vl-princ-to-string v)) ""))

;;; psa_comp — comprimento de polilinha (com verificacao [LISP-2])
(defun psa_comp (ent / d pts s p1 p2 i)
  (setq d (entget ent) pts '() s 0.0)
  (foreach p d
    (if (= (car p) 10)
      (setq pts (append pts (list (cdr p))))))
  ;; Correcao [LISP-2]: verificar que pts e lista valida
  (if (and (listp pts) (> (length pts) 1))
    (progn
      (setq i 0)
      (while (< i (- (length pts) 1))
        (setq p1 (nth i pts) p2 (nth (1+ i) pts))
        ;; verificar que p1 e p2 sao listas validas
        (if (and (listp p1) (listp p2))
          (setq s (+ s (distance p1 p2))))
        (setq i (1+ i)))) s) 0.0)

;;; psa_pt0 — primeiro ponto de entidade (com verificacao [LISP-2])
(defun psa_pt0 (ent / d pt)
  (setq d (entget ent) pt (cdr (assoc 10 d)))
  ;; Correcao [LISP-2]: retorna lista valida ou ponto zero
  (if (and pt (listp pt)) pt '(0.0 0.0 0.0)))

(prompt "\n[OK] extrair_prosaneamento.lsp v4.0 — EXTRAI_REDE\n")
(princ)
