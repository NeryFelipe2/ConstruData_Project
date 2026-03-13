;;; ==============================================================
;;; extrair_prosaneamento.lsp  v3.0
;;; Extrai dados da rede de esgoto diretamente do Civil 3D
;;; compativel com ProSaneamento (blocos com atributos MONTANTE,
;;; JUSANTE, EXTENSAO, DIAMETRO, DECLIV, COTATERRM, COTATERRJ,
;;; COTACOLM, COTACOLJ, PROFM, PROFJ)
;;;
;;; ENCODING: salve como ANSI (Windows-1252) no Civil 3D
;;; USO: APPLOAD -> este arquivo -> execute: EXTRAI_REDE
;;; Saida: CSV com cabecalho padronizado para processar_sabesp_v3.py
;;; ==============================================================

(defun c:EXTRAI_REDE (/ ss ent edata tipo n arq nome-arq sep
                        pv-m pv-j ext dn decl
                        ctm ctj ccm ccj pm pj xm ym)
  (setq sep ";")
  (setq nome-arq
    (getfiled "Salvar CSV - Rede de Esgoto ProSaneamento"
              "C:\\PROJETOS\\SABESP\\01_ENTRADA\\" "csv" 1))
  (if (not nome-arq) (progn (alert "Cancelado.") (exit)))

  (setq arq (open nome-arq "w"))
  ;; Cabecalho com nomes padronizados (sem acentos para evitar erros)
  (write-line
    (strcat "Montante" sep "Jusante" sep
            "Extensao_m" sep "Diametro_mm" sep "Declividade" sep
            "Cota_Ter_Montante" sep "Cota_Ter_Jusante" sep
            "Cota_Col_Montante" sep "Cota_Col_Jusante" sep
            "PROF_M" sep "PROF_J" sep "X" sep "Y") arq)

  (prompt "\nSelecione os trechos/blocos de esgoto (ENTER=todos): ")
  (setq ss (ssget))
  (if (not ss)
    (setq ss (ssget "X" (list (cons 0 "INSERT,LWPOLYLINE,LINE")))))
  (if (not ss) (progn (close arq) (alert "Sem entidades.") (exit)))

  (setq n 0)
  (repeat (sslength ss)
    (setq ent  (ssname ss n)
          edata (entget ent)
          tipo  (cdr (assoc 0 edata))
          pv-m nil pv-j nil ext nil dn nil decl nil
          ctm "0" ctj "0" ccm "0" ccj "0"
          pm "1.000" pj "1.000" xm 0.0 ym 0.0)

    (cond
      ;; Blocos ProSaneamento com atributos
      ((= tipo "INSERT")
       (setq pv-m (or (ps:atr ent "MONTANTE") (ps:atr ent "PV_MONT") ""))
       (setq pv-j (or (ps:atr ent "JUSANTE")  (ps:atr ent "PV_JUS")  ""))
       (setq ext  (or (ps:atr ent "EXTENSAO") (ps:atr ent "COMP")     "0"))
       (setq dn   (or (ps:atr ent "DIAMETRO") (ps:atr ent "DN")       "200"))
       (setq decl (or (ps:atr ent "DECLIV")   (ps:atr ent "I")        "0.005"))
       (setq ctm  (or (ps:atr ent "COTATERRM") "0"))
       (setq ctj  (or (ps:atr ent "COTATERRJ") "0"))
       (setq ccm  (or (ps:atr ent "COTACOLM")  "0"))
       (setq ccj  (or (ps:atr ent "COTACOLJ")  "0"))
       (setq pm   (or (ps:atr ent "PROFM")     "1.000"))
       (setq pj   (or (ps:atr ent "PROFJ")     "1.000"))
       (setq pt   (cdr (assoc 10 edata)))
       (setq xm (car pt) ym (cadr pt))
      )
      ;; Polilinhas (tubos desenhados como linha)
      ((or (= tipo "LWPOLYLINE") (= tipo "LINE"))
       (setq pv-m (cdr (assoc 8 edata)))   ; layer = nome do trecho
       (setq pv-j "")
       (setq dn   "200")
       (setq decl "0.005")
       (setq ext  (rtos (ps:comp ent) 2 3))
       (setq pt   (ps:pt0 ent))
       (setq xm (car pt) ym (cadr pt))
      )
    )

    (if (and pv-m ext (not (= (vl-string-trim " " (ps:s pv-m)) "")))
      (write-line
        (strcat (ps:s pv-m) sep (ps:s pv-j) sep
                (ps:s ext) sep (ps:s dn) sep (ps:s decl) sep
                ctm sep ctj sep ccm sep ccj sep pm sep pj sep
                (rtos xm 2 3) sep (rtos ym 2 3)) arq))
    (setq n (1+ n))
  )
  (close arq)
  (prompt (strcat "\n[OK] " (itoa n) " trechos -> " nome-arq "\n"))
  (alert  (strcat (itoa n) " trechos exportados!\n\n" nome-arq))
  (princ)
)

;;; Auxiliares
(defun ps:atr (bloco tag / e d r)
  (setq r nil e (entnext bloco))
  (while (and e (not (= (cdr (assoc 0 (entget e))) "SEQEND")))
    (setq d (entget e))
    (if (and (= (cdr (assoc 0 d)) "ATTRIB")
             (= (strcase (cdr (assoc 2 d))) (strcase tag)))
      (progn (setq r (cdr (assoc 1 d))) (setq e nil))
      (setq e (entnext e)))) r)

(defun ps:s (v)
  (if v (vl-string-trim " " (vl-princ-to-string v)) ""))

(defun ps:comp (ent / d pts s p1 p2 i)
  (setq d (entget ent) pts '() s 0)
  (foreach p d (if (= (car p) 10) (setq pts (append pts (list (cdr p))))))
  (if (< (length pts) 2) 0
    (progn (setq i 0)
      (while (< i (- (length pts) 1))
        (setq p1 (nth i pts) p2 (nth (1+ i) pts))
        (setq s (+ s (distance p1 p2))) (setq i (1+ i))) s)))

(defun ps:pt0 (ent / d) (setq d (entget ent))
  (or (cdr (assoc 10 d)) '(0.0 0.0 0.0)))

(prompt "\n[OK] extrair_prosaneamento.lsp v3.0 carregado -> EXTRAI_REDE\n")
(princ)
