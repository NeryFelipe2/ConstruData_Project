(defun c:CONVERTER_TUDO_MASSA ()
  ; Seleciona todos os tubos e caixas nos layers específicos
  (setq ss (ssget "X" '((-4 . "<OR")
                         (8 . "TUBO_PVC")
                         (8 . "PONTOS-Caixas - Esgoto_U")
                         (8 . "PONTOS-CAIXAS_U")
                       (-4 . "OR>"))))
  
  (if ss
    (progn
      ; Seleciona o conjunto no CAD antes de chamar o comando
      (sssetfirst nil ss) 
      ; Chama o comando e usa o conjunto de seleção anterior (P de Previous)
      (command-s "_AeccCreateNetworkFromObject" "P" "")
      (princ (strcat "\nConvertendo " (itoa (sslength ss)) " objetos de uma vez!"))
    )
    (princ "\nNenhum objeto encontrado nos layers.")
  )
  (princ)
)
