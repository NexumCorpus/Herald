param([switch]$WithQQP)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$d = '161ece9501cf0a11f3e48bd356eaa82de46d6a09'
$m = '30b0a37ccaaa32f332884b96992754e246e48c5f'
New-Item -ItemType Directory -Force model | Out-Null
$expected = @{
 'paws-train.parquet' = '8DC9AD3E5F30AD9A86B290FE236D528EF23A5751FEC9A35D99CBACF68BA277CF'
 'paws-validation.parquet' = '7760D829453764BA342A6F562809A8ED21C2C3EEC3FD9FFA544089F145D42F6D'
 'paws-test.parquet' = 'AE342FF12BB84B84B95F468ABF5DB6CB7C7BD578271299FE9C99BE75B8132F4D'
 'model/model.safetensors' = '7FB69AD9F6866D8983183C930E33828F326470BF6AD8BBB2AD4ED957A92E9414'
 'model/config.json' = '508E1F01AAE55D73355CBDD82609BE2F43BA5A0D3428837ADBE56CF8391F8B39'
 'model/vocab.txt' = '07ECED375CEC144D27C900241F3E339478DEC958F92FDDBC551F295C992038A3'
}
function Check-Input([string]$File,[string]$Uri) {
 if (!(Test-Path -LiteralPath $File)) {
  Invoke-WebRequest -Uri $Uri -OutFile $File
 }
 if ((Get-FileHash -LiteralPath $File -Algorithm SHA256).Hash -ne $expected[$File]) {
  throw "Unexpected bytes for $File. No benchmark was run."
 }
}
foreach ($part in @('train','validation','test')) {
 Check-Input "paws-$part.parquet" "https://huggingface.co/datasets/google-research-datasets/paws/resolve/$d/labeled_final/$part-00000-of-00001.parquet"
}
foreach ($file in @('model.safetensors','vocab.txt','config.json')) {
 Check-Input "model/$file" "https://huggingface.co/google/bert_uncased_L-2_H-128_A-2/resolve/$m/$file"
}
$m | Set-Content -Encoding ascii model-revision.txt
if ($WithQQP) {
 $g='bcdcba79d07bc864c1c254ccfcedcce55bcc9a8c'
 $expected['qqp/train.parquet']='4D6F02E643F7C36E9A4F7D4971A5EE9BD74063A319452FE6C87850C739774CD7'
 $expected['qqp/validation.parquet']='EFD86A539C412D74874EE451573D7BD142F56C47FE36DE033B9F367D8BB0FA71'
 New-Item -ItemType Directory -Force qqp | Out-Null
 foreach ($part in @('train','validation')) {
  Check-Input "qqp/$part.parquet" "https://huggingface.co/datasets/nyu-mll/glue/resolve/$g/qqp/$part-00000-of-00001.parquet"
 }
 $g | Set-Content -Encoding ascii glue-revision.txt
}
Write-Output 'All pinned inputs verified.'
