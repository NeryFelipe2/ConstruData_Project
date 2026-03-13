(if(and(getvar"DWGNAME")(/=(getvar"DWGNAME")""))
  (progn
    (if(and(wcmatch(strcase(getvar"DWGNAME"))"DRAWING#*.DWG,DESENHO#*.DWG")(not(findfile(strcat(getvar"DWGPREFIX")(getvar"DWGNAME")))))
      (defun c:ini_()(if(not carrega)(inicia_carga)))
      (defun c:ini_()(if(not carrega)(progn(setq *L_CONT_SCR*(list "(carrega \"conf_ph\")"))(inicia_carga))(carrega "conf_ph")))
    )
    (if(not inicia_carga)
      (progn
        (princ "\nAguarde, carregando...")(princ)
        (if(findfile "pro_pic1.arx")
          (if(/= INICIAR_PIC 99)(arxload "pro_pic1.arx" 1))
        )
        (if(findfile "prop_pic.arx")
          (arxload "prop_pic.arx" 1)
        )
      )
    )
    (setvar "cmdecho" 0)
    (setvar "menuecho" 1)
    (defun S::STARTUP()
      (setq snmenu "PRO_SANE" sacuix nil)
      (if(getvar "ICADVER")
        (setq samenu(strcat snmenu "I.MNS"))
        (setq samenu(rtos(atof(getvar "ACADVER"))2 1)
              samenu(if(=(substr samenu(-(strlen samenu)1))".0")(substr samenu 1(-(strlen samenu)2))samenu)
              samenu(if(=(substr samenu(-(strlen samenu)1)1)".")(strcat(substr samenu 1(-(strlen samenu)2))(substr samenu(strlen samenu)))samenu)
              sacuix(strcat snmenu samenu(if(getvar "ZWCADPREFIX")"Z" "")"R.CUIX")
              samenu(strcat snmenu samenu ".MNS")
        )
      )
      (if(and(getvar "ZRXVERNUM")(<(atoi(getvar "ZRXVERNUM"))2018))(setq sacuix(strcat snmenu ".MNS")samenu sacuix))
      (foreach smenutmp(list "FERRO" "PRO_ELET" "PROHIDRO" "PRO_ARCD" "PRO_SANE" "PROALVES")(if(and(/= smenutmp snmenu)(menugroup smenutmp))(command "_menuunload" smenutmp)))
      (if(and sacuix(not(findfile sacuix))(findfile(substr sacuix 1(1-(strlen sacuix)))))(setq sacuix(substr sacuix 1(1-(strlen sacuix)))))
      (if(and sacuix(findfile sacuix))
        (progn
          (if(menugroup snmenu)(command "_menuunload" snmenu))
          (command "_menuload"(findfile sacuix))
        )
        (if(and(not(menugroup snmenu))(findfile samenu))(command "_menuload"(findfile samenu)))
      )
      (if(>(atof(getvar "ACADVER"))14.0)(command "_-toolbar" "Pro-Saneamento" "_s"))
      ;verifica existência de Vírus ACAD.VLX
      (if(and(>(atof(getvar "ACADVER"))14.0)(not(getvar "ICADVER"))(setq sel(ssget"_X"(list(list -3(list "*"))))))
        (progn
          (if(equal(cdadr(assoc -3(entget(ssname sel 0)(list "*"))))(list(cons 1000 "")))
            (progn
              (setq n 1 tem 1)
              (while(ssname sel n)
                (if(equal(cdadr(assoc -3(entget(ssname sel n)(list "*"))))(list(cons 1000 "")))(setq tem(1+ tem)))
                (setq n(1+ n))
              )
              (if(or(< tem 4)(> tem(*(sslength sel)0.5)))
                (progn
                  (command "_undo" "_e")
                  (command "_undo" "_b" "")
                  (if(and(getvar "CMDNAMES")(wcmatch(strcase(getvar "CMDNAMES"))"*UNDO*"))(command "_Y"))
                  (setq sel nil)(gc)
                  (setq sel(ssget"_X"(list(list -3(list "*")))))
                  (setq n 0 tem1 0)
                  (while(ssname sel n)
                    (if(equal(cdadr(assoc -3(entget(ssname sel n)(list "*"))))(list(cons 1000 "")))(setq tem1(1+ tem1)))
                    (setq n(1+ n))
                  )
                  (if(>= tem1 tem)
                    (alert(strcat "******   A Ç Ã O    d e    V Í R U S    D e t e c t a d a   ******\n\n"
                                  "Possivelmente este arquivo foi alterado por um Vírus que zera\n"
                                  "as propriedades dos objetos utilizados pelo programa.\n\n"
                                  "O Vírus pode estar instalado neste computador ou em outro\n"
                                  "computador no qual este arquivo foi utilizado!\n\n"
                                  "Este arquivo aparentemente está com os dados ZERADOS!\n\n"
                                  "Em nosso conhecimento o NORTON Antivírus pode remover o vírus!"
                          )
                    )
                    (alert(strcat "*******   A Ç Ã O    d e    V Í R U S    D e t e c t a d a   *******\n\n"
                                  "Possivelmente este computador está infectado por um Vírus que\n"
                                  "zera as propriedades dos objetos utilizados pelo programa.\n\n"
                                  "A ação do Vírus neste arquivo FOI DESFEITA!\n\n"
                                  "É aconselhável remover este Vírus, pois ele pode agir em arqui-\n"
                                  "vos abertos somente pelo AutoCAD ou com outros aplicativos!\n\n"
                                  "Em nosso conhecimento o NORTON Antivírus pode remover o vírus!"
                          )
                    )
                  )
                )
              )
            )
          )
          (setq sel nil)(gc)
        )
      )
      (c:ini_)
    )
    (setq arq nil)
    (if(and(>(atof(getvar "ACADVER"))14.0)(not(getvar "ICADVER"))
           (findfile(strcat(getvar "menuname")"doc.lsp"))
           (setq arq(open(findfile(strcat(getvar "menuname")"doc.lsp"))"r"))
           (wcmatch(while(setq tem1(read-line arq))(setq strx tem1))"*;;;jjyy*")
       )
      (alert(strcat "*******   A Ç Ã O    d e    V Í R U S    D e t e c t a d a   *******\n\n"
                    "Possivelmente este computador está infectado por um Vírus que\n"
                    "pode danificar o DWG e enviar o arquivo para a internet.\n\n"
                    "Em nosso conhecimento o NORTON Antivírus pode remover o vírus!\n\n\n"
                    "Se o programa parar de responder, Tecle [ESC]."
            )
      )
    )
    (if arq(close arq))
  )
)
;;;jjyy
