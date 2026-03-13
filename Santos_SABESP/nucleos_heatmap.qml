<!DOCTYPE qgis PUBLIC "http://mrcc.com/qgis.dtd" "SYSTEM">
<qgis version="3.0" styleCategories="AllStyleCategories">
  <renderer-v2 type="categorizedSymbol" attr="URGENCIA">
    <categories>
    <category value="Sem dados" label="Sem dados" symbol="0" render="true"/>
    <category value="Baixo" label="Baixo (<=30d)" symbol="1" render="true"/>
    <category value="Medio" label="Medio (31-90d)" symbol="2" render="true"/>
    <category value="Alto" label="Alto (91-180d)" symbol="3" render="true"/>
    <category value="Critico" label="Critico (>180d)" symbol="4" render="true"/>
    </categories>
    <symbols>
    <symbol name="0" type="marker" alpha="1">
      <layer class="SimpleMarker">
        <prop k="color" v="170,170,170,255"/>
        <prop k="outline_color" v="80,80,80,255"/>
        <prop k="outline_width" v="0.3"/>
        <prop k="size" v="5"/>
        <prop k="size_unit" v="MM"/>
        <prop k="name" v="circle"/>
      </layer>
    </symbol>
    <symbol name="1" type="marker" alpha="1">
      <layer class="SimpleMarker">
        <prop k="color" v="0,200,83,255"/>
        <prop k="outline_color" v="80,80,80,255"/>
        <prop k="outline_width" v="0.3"/>
        <prop k="size" v="5"/>
        <prop k="size_unit" v="MM"/>
        <prop k="name" v="circle"/>
      </layer>
    </symbol>
    <symbol name="2" type="marker" alpha="1">
      <layer class="SimpleMarker">
        <prop k="color" v="255,214,0,255"/>
        <prop k="outline_color" v="80,80,80,255"/>
        <prop k="outline_width" v="0.3"/>
        <prop k="size" v="5"/>
        <prop k="size_unit" v="MM"/>
        <prop k="name" v="circle"/>
      </layer>
    </symbol>
    <symbol name="3" type="marker" alpha="1">
      <layer class="SimpleMarker">
        <prop k="color" v="255,109,0,255"/>
        <prop k="outline_color" v="80,80,80,255"/>
        <prop k="outline_width" v="0.3"/>
        <prop k="size" v="5"/>
        <prop k="size_unit" v="MM"/>
        <prop k="name" v="circle"/>
      </layer>
    </symbol>
    <symbol name="4" type="marker" alpha="1">
      <layer class="SimpleMarker">
        <prop k="color" v="213,0,0,255"/>
        <prop k="outline_color" v="80,80,80,255"/>
        <prop k="outline_width" v="0.3"/>
        <prop k="size" v="5"/>
        <prop k="size_unit" v="MM"/>
        <prop k="name" v="circle"/>
      </layer>
    </symbol>
    </symbols>
  </renderer-v2>
  <labeling type="simple">
    <settings>
      <text-style fieldName="TAG" fontSize="7" fontFamily="Arial" textColor="0,0,0,255"/>
      <placement placement="0"/>
      <rendering scaleVisibility="1" scaleMin="1" scaleMax="50000"/>
    </settings>
  </labeling>
</qgis>
