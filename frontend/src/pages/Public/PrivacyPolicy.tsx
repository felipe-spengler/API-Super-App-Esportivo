import React from 'react';

export const PrivacyPolicy: React.FC = () => {
    return (
        <div className="max-w-4xl mx-auto px-4 py-12">
            <h1 className="text-3xl font-bold mb-2 text-gray-900">Política de Privacidade</h1>
            <p className="text-sm text-gray-500 mb-8">
                Última atualização: Dezembro de 2026 • Plataforma Esportes7 (Site e Aplicativos iOS/Android)
            </p>

            <section className="space-y-6 text-gray-700 leading-relaxed">
                <p>
                    A sua privacidade é importante para nós. Esta Política de Privacidade descreve como o <strong>Esportes7</strong>,
                    operado por <strong>Luiz Fernando Brogliatto Ferreira</strong> (<strong>https://esportes7.com.br</strong>),
                    coleta, utiliza e protege as informações dos usuários em nosso site e aplicativos móveis (iOS e Android),
                    em conformidade com a Lei Geral de Proteção de Dados (LGPD — Lei nº 13.709/2018).
                </p>

                <h2 className="text-xl font-semibold text-gray-900">1. Coleta de Informações</h2>
                <p>
                    Solicitamos informações pessoais apenas quando realmente necessárias para fornecer os serviços da plataforma
                    de gestão e acompanhamento de eventos esportivos, incluindo:
                </p>
                <ul className="list-disc pl-6 space-y-2">
                    <li><strong>Dados de cadastro e contato:</strong> nome, endereço de e-mail, telefone e documentos necessários para inscrições em campeonatos presenciais.</li>
                    <li><strong>Conteúdo enviado pelo usuário:</strong> fotos de perfil, escudos de equipes e informações de atletas/times cadastrados.</li>
                    <li><strong>Permissões do dispositivo (quando autorizadas):</strong> câmera e galeria para envio de fotos/escudos, e microfone/reconhecimento de voz exclusivamente durante a operação opcional de súmulas esportivas por árbitros e organizadores.</li>
                </ul>

                <h2 className="text-xl font-semibold text-gray-900">2. Uso dos Dados</h2>
                <p>
                    Utilizamos os dados coletados exclusivamente para a funcionalidade da plataforma: autenticação de usuários,
                    inscrição em campeonatos e corridas presenciais, exibição de tabelas, estatísticas e súmulas esportivas,
                    e comunicação de suporte. Não utilizamos dados pessoais para fins de rastreamento publicitário entre aplicativos de terceiros.
                </p>

                <h2 className="text-xl font-semibold text-gray-900">3. Compartilhamento e Segurança</h2>
                <p>
                    Retemos as informações apenas pelo tempo necessário para fornecer o serviço solicitado e protegemos os dados
                    com medidas técnicas e administrativas adequadas contra acesso não autorizado, perda ou divulgação indevida.
                    Não vendemos nem compartilhamos dados pessoais com terceiros para fins comerciais, exceto quando estritamente
                    necessário para o processamento de inscrições em eventos ou exigido por lei.
                </p>

                <h2 className="text-xl font-semibold text-gray-900">4. Seus Direitos e Exclusão de Conta</h2>
                <p>
                    Você pode acessar, corrigir ou solicitar a exclusão definitiva da sua conta e dos seus dados pessoais a qualquer
                    momento diretamente pelo aplicativo ou site em{' '}
                    <a href="/deletar-conta" className="text-indigo-600 font-medium hover:underline">
                        esportes7.com.br/deletar-conta
                    </a>, ou entrando em contato conosco pelo e-mail abaixo.
                </p>

                <h2 className="text-xl font-semibold text-gray-900">5. Compromisso do Usuário</h2>
                <p>
                    O usuário compromete-se a fazer uso adequado dos conteúdos e funcionalidades oferecidos pelo Esportes7,
                    não praticando atividades ilícitas, ofensivas ou que prejudiquem o funcionamento dos sistemas da plataforma.
                </p>

                <h2 className="text-xl font-semibold text-gray-900">6. Identificação e Contato</h2>
                <div className="bg-gray-50 border border-gray-200 rounded-xl p-5 space-y-1.5 text-sm">
                    <p><strong>Plataforma:</strong> Esportes7</p>
                    <p><strong>Responsável:</strong> Luiz Fernando Brogliatto Ferreira</p>
                    <p>
                        <strong>E-mail de suporte e privacidade:</strong>{' '}
                        <a href="mailto:luiz0067@gmail.com" className="text-indigo-600 font-medium hover:underline">
                            luiz0067@gmail.com
                        </a>
                    </p>
                    <p>
                        <strong>Site oficial:</strong>{' '}
                        <a href="https://esportes7.com.br" className="text-indigo-600 font-medium hover:underline">
                            https://esportes7.com.br
                        </a>
                    </p>
                </div>
            </section>
        </div>
    );
};
