<!DOCTYPE qgis PUBLIC 'http://mrcc.com/qgis.dtd' 'SYSTEM'>
<qgis version="3.28" styleCategories="Symbology">
  <renderer-v2 type="categorizedSymbol" attr="URGENCIA" enableorderby="0" forceraster="0" symbollevels="0" referencescale="-1">
    <categories>
      <category render="true" value="Sem dados" label="Sem dados (0 ligacoes)" symbol="0" uuid="{Sem dados}"/>
      <category render="true" value="Baixo" label="Baixo (ate 30 dias)" symbol="1" uuid="{Baixo}"/>
      <category render="true" value="Medio" label="Medio (31-90 dias)" symbol="2" uuid="{Medio}"/>
      <category render="true" value="Alto" label="Alto (91-180 dias)" symbol="3" uuid="{Alto}"/>
      <category render="true" value="Critico" label="Critico (>180 dias)" symbol="4" uuid="{Critico}"/>
    </categories>
    <symbols>
      <symbol type="marker" alpha="1" name="0" force_rhr="0" clip_to_extent="1">
        <layer locked="0" enabled="1" pass="0" class="SimpleMarker">
          <prop v="170,170,170,255" k="color"/>
          <prop v="35,35,35,255" k="outline_color"/>
          <prop v="solid" k="outline_style"/>
          <prop v="0.4" k="outline_width"/>
          <prop v="MM" k="outline_width_unit"/>
          <prop v="circle" k="name"/>
          <prop v="6" k="size"/>
          <prop v="MM" k="size_unit"/>
        </layer>
      </symbol>
      <symbol type="marker" alpha="1" name="1" force_rhr="0" clip_to_extent="1">
        <layer locked="0" enabled="1" pass="0" class="SimpleMarker">
          <prop v="0,200,83,255" k="color"/>
          <prop v="35,35,35,255" k="outline_color"/>
          <prop v="solid" k="outline_style"/>
          <prop v="0.4" k="outline_width"/>
          <prop v="MM" k="outline_width_unit"/>
          <prop v="circle" k="name"/>
          <prop v="6" k="size"/>
          <prop v="MM" k="size_unit"/>
        </layer>
      </symbol>
      <symbol type="marker" alpha="1" name="2" force_rhr="0" clip_to_extent="1">
        <layer locked="0" enabled="1" pass="0" class="SimpleMarker">
          <prop v="255,214,0,255" k="color"/>
          <prop v="35,35,35,255" k="outline_color"/>
          <prop v="solid" k="outline_style"/>
          <prop v="0.4" k="outline_width"/>
          <prop v="MM" k="outline_width_unit"/>
          <prop v="circle" k="name"/>
          <prop v="6" k="size"/>
          <prop v="MM" k="size_unit"/>
        </layer>
      </symbol>
      <symbol type="marker" alpha="1" name="3" force_rhr="0" clip_to_extent="1">
        <layer locked="0" enabled="1" pass="0" class="SimpleMarker">
          <prop v="255,109,0,255" k="color"/>
          <prop v="35,35,35,255" k="outline_color"/>
          <prop v="solid" k="outline_style"/>
          <prop v="0.4" k="outline_width"/>
          <prop v="MM" k="outline_width_unit"/>
          <prop v="circle" k="name"/>
          <prop v="6" k="size"/>
          <prop v="MM" k="size_unit"/>
        </layer>
      </symbol>
      <symbol type="marker" alpha="1" name="4" force_rhr="0" clip_to_extent="1">
        <layer locked="0" enabled="1" pass="0" class="SimpleMarker">
          <prop v="213,0,0,255" k="color"/>
          <prop v="35,35,35,255" k="outline_color"/>
          <prop v="solid" k="outline_style"/>
          <prop v="0.4" k="outline_width"/>
          <prop v="MM" k="outline_width_unit"/>
          <prop v="circle" k="name"/>
          <prop v="6" k="size"/>
          <prop v="MM" k="size_unit"/>
        </layer>
      </symbol>
    </symbols>
  </renderer-v2>
</qgis>